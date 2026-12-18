/**
 * Photos and videos of a service or category (SVC-543), on the SVC-542 API.
 *
 * Upload, per file: prepare it in the browser (media-browser.ts: a photo is
 * re-encoded to WebP, at most 1600 px on its longest edge; a video keeps its
 * bytes and gets a WebP poster from its frame at 1 s), then POST upload-url, PUT
 * the bytes straight to S3 with XMLHttpRequest for the progress bar, then POST
 * /media to register the key. A video's poster goes up first, as its own image
 * key. At most 3 files are in flight; a failed one doesn't stop the others.
 *
 * A retry always asks for a new upload-url: the old one expires after 900 s, and
 * a register the backend refused has already deleted the uploaded file (SVC-542
 * review C3). What preparing made is kept, so nothing is resized twice.
 *
 * At most 20 active items per owner. The count here is the saved active rows
 * plus the files in flight, so picking can't overshoot it; the backend checks
 * again and its refusal fails only that file.
 */
import { ApiError, apiFetch } from "@/lib/api";
import { CATALOG_PATH, catalogErrorMessage } from "@/lib/catalog";

export type MediaOwner = "service" | "category";
export type MediaKind = "image" | "video";

/** One item, active or not, as the backend's AdminCatalogMediaRow sends it. */
export interface AdminMediaRow {
  id: string;
  service_id: string | null;
  category_id: string | null;
  kind: MediaKind;
  url: string;
  s3_key: string;
  poster_url: string | null;
  poster_s3_key: string | null;
  alt_text: string | null;
  width: number | null;
  height: number | null;
  duration_seconds: number | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

const MB = 1024 * 1024;
export const MAX_MEDIA = 20;
export const MAX_IMAGE_BYTES = 5 * MB;
export const MAX_VIDEO_BYTES = 60 * MB;
export const MAX_EDGE = 1600;
export const WEBP_QUALITY = 0.82;
export const UPLOAD_CONCURRENCY = 3;
export const ALT_TEXT_MAX = 200;

export const MEDIA_HELP =
  "Photos: landscape 4:3 or square, people at work, natural light. Videos: mp4, under 30 seconds, plays muted. The first photo is the cover.";
export const ALT_PLACEHOLDER = "Describe the photo, e.g. Pro cleaning a bathroom";

// --- API ---------------------------------------------------------------------

export const MEDIA_PATH = `${CATALOG_PATH}/media`;

export interface UploadUrlRequest {
  owner: MediaOwner;
  owner_id: string;
  kind: MediaKind;
  content_type: string;
  size_bytes: number;
}

export interface UploadUrl {
  upload_url: string;
  s3_key: string;
  public_url: string;
  expires_in: number;
}

export interface MediaCreateBody {
  owner: MediaOwner;
  owner_id: string;
  kind: MediaKind;
  s3_key: string;
  poster_s3_key?: string;
  width: number;
  height: number;
  duration_seconds?: number;
}

const send = <T>(path: string, method: string, body?: unknown) =>
  apiFetch<T>(path, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

export function requestUploadUrl(body: UploadUrlRequest): Promise<UploadUrl> {
  return send<UploadUrl>(`${MEDIA_PATH}/upload-url`, "POST", body);
}

export function registerMedia(body: MediaCreateBody): Promise<AdminMediaRow> {
  return send<AdminMediaRow>(MEDIA_PATH, "POST", body);
}

/** Every item of the owner, active or not, in the new order. Returns them all. */
export function reorderMedia(owner: MediaOwner, ownerId: string, ids: string[]) {
  return send<AdminMediaRow[]>(`${MEDIA_PATH}/order`, "PUT", { owner, owner_id: ownerId, ids });
}

/** `alt_text: null` clears it. */
export function patchMedia(id: string, patch: { alt_text: string | null }) {
  return send<AdminMediaRow>(`${MEDIA_PATH}/${encodeURIComponent(id)}`, "PATCH", patch);
}

export function deleteMedia(id: string): Promise<void> {
  return send<void>(`${MEDIA_PATH}/${encodeURIComponent(id)}`, "DELETE");
}

// --- Rules -------------------------------------------------------------------

/** A file the browser can't use: undecodable, or too big even after resizing. */
export class MediaFileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MediaFileError";
  }
}

/** The S3 PUT failed: a network error, or S3 refused it (an expired URL, say). */
export class UploadError extends Error {
  constructor() {
    super("The upload failed. Check the connection, then retry.");
    this.name = "UploadError";
  }
}

export type FileCheck = { ok: true; kind: MediaKind } | { ok: false; message: string };

/**
 * What a picked file is, before anything is sent. A video must be mp4 and at
 * most 60 MB. Any image type passes here: it's re-encoded to WebP, and one the
 * browser can't decode (HEIC) fails while preparing, with its own message.
 */
export function checkFile(file: Pick<File, "name" | "type" | "size">): FileCheck {
  const type = file.type.toLowerCase();
  const mp4 = type === "video/mp4" || (type === "" && /\.mp4$/i.test(file.name));
  if (mp4) {
    if (file.size > MAX_VIDEO_BYTES) {
      return {
        ok: false,
        message: `${file.name} is over 60 MB. Videos can be at most 60 MB.`,
      };
    }
    return { ok: true, kind: "video" };
  }
  if (type.startsWith("video/")) {
    return { ok: false, message: `${file.name} isn't an mp4. Videos must be mp4.` };
  }
  if (type.startsWith("image/")) return { ok: true, kind: "image" };
  return { ok: false, message: `${file.name} isn't a photo or a video.` };
}

/** The longest edge down to `max`, never up. */
export function fitWithin(width: number, height: number, max = MAX_EDGE) {
  const longest = Math.max(width, height);
  if (longest <= max) return { width, height };
  const scale = max / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export function activeCount(rows: readonly AdminMediaRow[]): number {
  return rows.filter((media) => media.is_active).length;
}

export function isInFlight(item: Pick<UploadItem, "phase">): boolean {
  return item.phase !== "failed";
}

/** Saved active rows plus files still on their way: what the 20 is measured against. */
export function usedCount(rows: readonly AdminMediaRow[], items: readonly UploadItem[]): number {
  return activeCount(rows) + items.filter(isInFlight).length;
}

/**
 * Which picked files to queue: the valid ones, as many as still fit. Every file
 * left out gets a line, so nothing disappears silently.
 */
export function planPick(
  files: readonly File[],
  rows: readonly AdminMediaRow[],
  items: readonly UploadItem[],
): { accepted: { file: File; kind: MediaKind }[]; messages: string[] } {
  const messages: string[] = [];
  const valid: { file: File; kind: MediaKind }[] = [];
  for (const file of files) {
    const check = checkFile(file);
    if (check.ok) valid.push({ file, kind: check.kind });
    else messages.push(check.message);
  }
  const room = Math.max(0, MAX_MEDIA - usedCount(rows, items));
  const accepted = valid.slice(0, room);
  const skipped = valid.length - accepted.length;
  if (skipped > 0) {
    messages.push(
      `Only ${room} more fit, so ${skipped} ${skipped === 1 ? "file was" : "files were"} skipped.`,
    );
  }
  return { accepted, messages };
}

/** The app's cover: the active image with the lowest sort_order (backend media_for). */
export function coverId(rows: readonly AdminMediaRow[]): string | null {
  return rows.find((media) => media.is_active && media.kind === "image")?.id ?? null;
}

/** Every id, with the one at `index` swapped with its neighbour; null at an end. */
export function moveIds(rows: readonly AdminMediaRow[], index: number, delta: -1 | 1) {
  const target = index + delta;
  if (index < 0 || index >= rows.length || target < 0 || target >= rows.length) return null;
  const ids = rows.map((media) => media.id);
  [ids[index], ids[target]] = [ids[target], ids[index]];
  return ids;
}

export function mediaErrorMessage(err: unknown): string {
  if (err instanceof MediaFileError || err instanceof UploadError) return err.message;
  if (err instanceof ApiError) {
    switch (err.code) {
      case "MEDIA_TYPE_NOT_ALLOWED":
        return "This file type isn't allowed. Photos: JPEG, PNG or WebP. Videos: mp4.";
      case "MEDIA_TOO_LARGE":
        return "This file is too large. Photos can be at most 5 MB, videos 60 MB.";
      case "MEDIA_LIMIT_REACHED":
        return "20 is the most a service or category can have. Delete one, then upload this file again.";
      case "MEDIA_NOT_UPLOADED":
        return "The file didn't reach storage. Upload it again.";
      case "MEDIA_KEY_INVALID":
      case "MEDIA_ALREADY_REGISTERED":
        return "This upload can't be saved. Upload the file again.";
      case "MEDIA_ORDER_MISMATCH":
        return "The photos and videos changed somewhere else. Reload the page.";
      case "MEDIA_NOT_FOUND":
        return "This photo or video no longer exists. Reload the page.";
    }
  }
  return catalogErrorMessage(err);
}

/** A file that can never pass gets no Retry; anything else may work next time. */
export function describeUploadError(err: unknown): { message: string; retryable: boolean } {
  const permanent =
    err instanceof MediaFileError ||
    (err instanceof ApiError &&
      (err.status === 403 ||
        err.code === "MEDIA_TYPE_NOT_ALLOWED" ||
        err.code === "MEDIA_TOO_LARGE"));
  return { message: mediaErrorMessage(err), retryable: !permanent };
}

// --- Upload --------------------------------------------------------------------

export interface PreparedImage {
  kind: "image";
  blob: Blob;
  contentType: string;
  width: number;
  height: number;
}

export interface PreparedVideo {
  kind: "video";
  blob: Blob;
  contentType: "video/mp4";
  width: number;
  height: number;
  durationSeconds: number;
  poster: { blob: Blob; contentType: string };
}

export type Prepared = PreparedImage | PreparedVideo;

/** PUT to a presigned URL with the Content-Type it was signed with, reporting 0..1. */
export function putWithProgress(
  url: string,
  blob: Blob,
  contentType: string,
  onProgress: (fraction: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", contentType);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) onProgress(event.loaded / event.total);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(1);
        resolve();
      } else {
        reject(new UploadError());
      }
    };
    xhr.onerror = () => reject(new UploadError());
    xhr.send(blob);
  });
}

export type UploadPhase = "queued" | "preparing" | "uploading" | "registering" | "failed";

export interface UploadItem {
  id: string;
  file: File;
  kind: MediaKind;
  phase: UploadPhase;
  /** 0..1 of the bytes PUT so far, poster included. */
  progress: number;
  error: string | null;
  retryable: boolean;
  /** Kept across a retry, so a file is prepared once. */
  prepared: Prepared | null;
}

type ItemPatch = Partial<Pick<UploadItem, "phase" | "progress" | "prepared">>;

export interface UploadDeps {
  prepare: (file: File, kind: MediaKind) => Promise<Prepared>;
  requestUploadUrl: (body: UploadUrlRequest) => Promise<UploadUrl>;
  put: (
    url: string,
    blob: Blob,
    contentType: string,
    onProgress: (fraction: number) => void,
  ) => Promise<void>;
  register: (body: MediaCreateBody) => Promise<AdminMediaRow>;
}

/** One file, start to finish: prepare (unless done before), upload, register. */
export function makeUploadRunner(owner: MediaOwner, ownerId: string, deps: UploadDeps) {
  return async (item: UploadItem, update: (patch: ItemPatch) => void): Promise<AdminMediaRow> => {
    let prepared = item.prepared;
    if (!prepared) {
      update({ phase: "preparing" });
      prepared = await deps.prepare(item.file, item.kind);
      update({ prepared });
    }
    update({ phase: "uploading", progress: 0 });

    const files: { kind: MediaKind; blob: Blob; contentType: string }[] = [];
    if (prepared.kind === "video") {
      files.push({ kind: "image", ...prepared.poster });
    }
    files.push({ kind: prepared.kind, blob: prepared.blob, contentType: prepared.contentType });
    const total = files.reduce((sum, f) => sum + f.blob.size, 0) || 1;
    let before = 0;
    const keys: string[] = [];
    for (const f of files) {
      // A fresh URL every time, retries included.
      const target = await deps.requestUploadUrl({
        owner,
        owner_id: ownerId,
        kind: f.kind,
        content_type: f.contentType,
        size_bytes: f.blob.size,
      });
      const offset = before;
      await deps.put(target.upload_url, f.blob, f.contentType, (fraction) =>
        update({ progress: (offset + fraction * f.blob.size) / total }),
      );
      before += f.blob.size;
      keys.push(target.s3_key);
    }

    update({ phase: "registering" });
    const body: MediaCreateBody = {
      owner,
      owner_id: ownerId,
      kind: prepared.kind,
      s3_key: keys[keys.length - 1],
      width: prepared.width,
      height: prepared.height,
    };
    if (prepared.kind === "video") {
      body.poster_s3_key = keys[0];
      body.duration_seconds = prepared.durationSeconds;
    }
    return deps.register(body);
  };
}

export interface UploadQueue {
  add: (entries: { file: File; kind: MediaKind }[]) => void;
  retry: (id: string) => void;
  /** Drop a failed file from the list. */
  remove: (id: string) => void;
  items: () => readonly UploadItem[];
  subscribe: (listener: () => void) => () => void;
}

/**
 * Files waiting, uploading or failed. At most `limit` run at once; each one that
 * settles, either way, starts the next. A finished file leaves the list and its
 * row goes to `onUploaded`.
 */
export function createUploadQueue(options: {
  limit?: number;
  run: (item: UploadItem, update: (patch: ItemPatch) => void) => Promise<AdminMediaRow>;
  onUploaded: (row: AdminMediaRow, item: UploadItem) => void;
}): UploadQueue {
  const limit = options.limit ?? UPLOAD_CONCURRENCY;
  let items: UploadItem[] = [];
  let running = 0;
  let nextId = 0;
  const listeners = new Set<() => void>();

  const emit = () => listeners.forEach((listener) => listener());
  const patch = (id: string, change: Partial<UploadItem>) => {
    items = items.map((entry) => (entry.id === id ? { ...entry, ...change } : entry));
    emit();
  };

  function start(item: UploadItem) {
    running += 1;
    const current = () => items.find((entry) => entry.id === item.id) ?? item;
    options
      .run(item, (change) => patch(item.id, change))
      .then(
        (row) => {
          const done = current();
          items = items.filter((entry) => entry.id !== item.id);
          emit();
          options.onUploaded(row, done);
        },
        (err: unknown) => {
          const { message, retryable } = describeUploadError(err);
          patch(item.id, { phase: "failed", error: message, retryable });
        },
      )
      .finally(() => {
        running -= 1;
        pump();
      });
  }

  function pump() {
    while (running < limit) {
      const next = items.find((entry) => entry.phase === "queued");
      if (!next) return;
      // Claim it before the run starts, so the loop can't pick it twice.
      patch(next.id, { phase: "preparing" });
      start(items.find((entry) => entry.id === next.id)!);
    }
  }

  return {
    add(entries) {
      items = [
        ...items,
        ...entries.map(({ file, kind }) => ({
          id: `upload-${++nextId}`,
          file,
          kind,
          phase: "queued" as const,
          progress: 0,
          error: null,
          retryable: true,
          prepared: null,
        })),
      ];
      emit();
      pump();
    },
    retry(id) {
      const item = items.find((entry) => entry.id === id);
      if (!item || item.phase !== "failed" || !item.retryable) return;
      patch(id, { phase: "queued", progress: 0, error: null });
      pump();
    },
    remove(id) {
      items = items.filter((entry) => !(entry.id === id && entry.phase === "failed"));
      emit();
    },
    items: () => items,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
