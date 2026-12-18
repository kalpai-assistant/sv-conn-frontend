/**
 * The media manager's rules, upload pipeline and queue (SVC-543). The browser's
 * canvas and <video> live in media-browser.ts and are faked here: jsdom has
 * neither. Real Chromium runs them in e2e/catalog-media.spec.ts.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api";
import {
  MAX_MEDIA,
  MediaFileError,
  activeCount,
  checkFile,
  coverId,
  createUploadQueue,
  describeUploadError,
  fitWithin,
  isInFlight,
  makeUploadRunner,
  mediaErrorMessage,
  moveIds,
  planPick,
  putWithProgress,
  type AdminMediaRow,
  type Prepared,
  type UploadDeps,
  type UploadItem,
} from "@/lib/catalog-media";

const OWNER = "s0000000-0000-4000-8000-000000000001";
const MB = 1024 * 1024;

function row(id: string, extra: Partial<AdminMediaRow> = {}): AdminMediaRow {
  return {
    id,
    service_id: OWNER,
    category_id: null,
    kind: "image",
    url: `https://cdn.test/${id}.webp`,
    s3_key: `catalog-media/service/${OWNER}/${id}.webp`,
    poster_url: null,
    poster_s3_key: null,
    alt_text: null,
    width: 1600,
    height: 1200,
    duration_seconds: null,
    sort_order: 0,
    is_active: true,
    created_at: "2026-12-18T00:00:00Z",
    updated_at: "2026-12-18T00:00:00Z",
    ...extra,
  };
}

function file(name: string, type: string, size = 1000): File {
  const f = new File(["x"], name, { type });
  Object.defineProperty(f, "size", { value: size });
  return f;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("checkFile", () => {
  /** FAILURE CAUGHT: a .mov or a 61 MB mp4 reaches upload-url, which refuses it
   * only after the admin waited; the ticket wants an inline error up front. */
  it("refuses a video that isn't mp4, or is over 60 MB, before anything is sent", () => {
    expect(checkFile(file("a.mov", "video/quicktime"))).toEqual({
      ok: false,
      message: "a.mov isn't an mp4. Videos must be mp4.",
    });
    expect(checkFile(file("big.mp4", "video/mp4", 60 * MB + 1))).toEqual({
      ok: false,
      message: "big.mp4 is over 60 MB. Videos can be at most 60 MB.",
    });
    expect(checkFile(file("ok.mp4", "video/mp4", 60 * MB))).toEqual({ ok: true, kind: "video" });
  });

  /** FAILURE CAUGHT: Windows sometimes leaves File.type empty; an .mp4 then
   * reads as "not a photo or video" and can't be added at all. */
  it("takes an .mp4 with no type as a video, and any image type as a photo", () => {
    expect(checkFile(file("clip.MP4", ""))).toEqual({ ok: true, kind: "video" });
    expect(checkFile(file("p.heic", "image/heic"))).toEqual({ ok: true, kind: "image" });
    expect(checkFile(file("notes.pdf", "application/pdf"))).toEqual({
      ok: false,
      message: "notes.pdf isn't a photo or a video.",
    });
  });
});

describe("fitWithin", () => {
  /** FAILURE CAUGHT: the resize caps the short edge, or upscales a small photo
   * (blurry and bigger), or a `<` / `<=` slip scales a 1600 px edge anyway. */
  it("scales the longest edge down to 1600 and never up", () => {
    expect(fitWithin(4000, 3000)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(3000, 4000)).toEqual({ width: 1200, height: 1600 });
    expect(fitWithin(3000, 2000)).toEqual({ width: 1600, height: 1067 });
    expect(fitWithin(1600, 900)).toEqual({ width: 1600, height: 900 });
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  });
});

describe("planPick and the count", () => {
  /** FAILURE CAUGHT: the n/20 limit counts only saved rows, so files still
   * uploading overshoot 20 and the backend refuses the late ones. */
  it("counts files in flight against the 20, and not failed ones", () => {
    const rows = Array.from({ length: 16 }, (_, i) => row(`m${i}`));
    const inFlight = [{ phase: "uploading" }, { phase: "queued" }] as UploadItem[];
    const failed = [{ phase: "failed" }] as UploadItem[];
    const picked = Array.from({ length: 5 }, (_, i) => file(`p${i}.jpg`, "image/jpeg"));
    const plan = planPick(picked, rows, [...inFlight, ...failed]);
    expect(plan.accepted.map((entry) => entry.file.name)).toEqual(["p0.jpg", "p1.jpg"]);
    expect(plan.messages).toEqual(["Only 2 more fit, so 3 files were skipped."]);
  });

  /** FAILURE CAUGHT: hidden rows (from the SVC-542 copy) count toward the 20,
   * though the backend counts only active ones. */
  it("leaves hidden rows out of the count", () => {
    const rows = [row("a"), row("b", { is_active: false })];
    expect(activeCount(rows)).toBe(1);
    expect(isInFlight({ phase: "registering" } as UploadItem)).toBe(true);
    expect(isInFlight({ phase: "failed" } as UploadItem)).toBe(false);
  });

  it("keeps a refused file's message, and accepts none once full", () => {
    const rows = Array.from({ length: MAX_MEDIA }, (_, i) => row(`m${i}`));
    const plan = planPick(
      [file("a.mov", "video/quicktime"), file("b.jpg", "image/jpeg")],
      rows,
      [],
    );
    expect(plan.accepted).toEqual([]);
    expect(plan.messages).toEqual([
      "a.mov isn't an mp4. Videos must be mp4.",
      "Only 0 more fit, so 1 file was skipped.",
    ]);
  });
});

describe("coverId and moveIds", () => {
  /** FAILURE CAUGHT: the Cover badge lands on a video or a hidden row, while the
   * app's cover is the first ACTIVE IMAGE (backend media_for). */
  it("marks the first active image as the cover", () => {
    const rows = [row("v", { kind: "video" }), row("h", { is_active: false }), row("p"), row("q")];
    expect(coverId(rows)).toBe("p");
    expect(coverId([row("v", { kind: "video" })])).toBeNull();
  });

  /** FAILURE CAUGHT: the order PUT leaves out hidden ids, and the backend refuses
   * it with MEDIA_ORDER_MISMATCH; or an end item moves off the list. */
  it("swaps neighbours and sends every id once, hidden ones included", () => {
    const rows = [row("a"), row("h", { is_active: false }), row("c")];
    expect(moveIds(rows, 2, -1)).toEqual(["a", "c", "h"]);
    expect(moveIds(rows, 0, 1)).toEqual(["h", "a", "c"]);
    expect(moveIds(rows, 0, -1)).toBeNull();
    expect(moveIds(rows, 2, 1)).toBeNull();
  });
});

describe("error copy", () => {
  /** FAILURE CAUGHT (SVC-542 review C3): a register refused for the limit has
   * already deleted the uploaded file, so copy saying "retry" would mislead. */
  it("tells the admin to upload again when the limit refused a file", () => {
    const err = new ApiError(422, "At most 20", "MEDIA_LIMIT_REACHED");
    expect(mediaErrorMessage(err)).toBe(
      "20 is the most a service or category can have. Delete one, then upload this file again.",
    );
    expect(describeUploadError(err).retryable).toBe(true);
  });

  /** FAILURE CAUGHT: a file the backend will always refuse offers Retry forever. */
  it("offers no Retry for a file that can never pass", () => {
    expect(describeUploadError(new ApiError(422, "x", "MEDIA_TOO_LARGE")).retryable).toBe(false);
    expect(describeUploadError(new ApiError(422, "x", "MEDIA_TYPE_NOT_ALLOWED")).retryable).toBe(
      false,
    );
    expect(describeUploadError(new MediaFileError("can't read")).retryable).toBe(false);
    expect(describeUploadError(new Error("network")).retryable).toBe(true);
  });

  it("names a changed order as stale, so the admin reloads", () => {
    expect(mediaErrorMessage(new ApiError(422, "x", "MEDIA_ORDER_MISMATCH"))).toMatch(
      /Reload the page/,
    );
  });
});

describe("putWithProgress", () => {
  type Fake = {
    method?: string;
    url?: string;
    headers: Record<string, string>;
    body?: unknown;
    status: number;
    upload: { onprogress: ((e: ProgressEvent) => void) | null };
    onload: (() => void) | null;
    onerror: (() => void) | null;
  };
  let last: Fake | null = null;

  function stubXhr() {
    class FakeXhr {
      headers: Record<string, string> = {};
      status = 0;
      upload = { onprogress: null as ((e: ProgressEvent) => void) | null };
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      method?: string;
      url?: string;
      body?: unknown;
      constructor() {
        last = this as unknown as Fake;
      }
      open(method: string, url: string) {
        this.method = method;
        this.url = url;
      }
      setRequestHeader(name: string, value: string) {
        this.headers[name] = value;
      }
      send(body: unknown) {
        this.body = body;
      }
    }
    vi.stubGlobal("XMLHttpRequest", FakeXhr);
  }

  afterEach(() => {
    vi.unstubAllGlobals();
    last = null;
  });

  /** FAILURE CAUGHT: a switch to fetch() loses upload progress, or a Content-Type
   * other than the signed one makes S3 refuse the presigned PUT. */
  it("PUTs the blob with the signed Content-Type and reports progress", async () => {
    stubXhr();
    const blob = new Blob(["abc"], { type: "image/webp" });
    const progress: number[] = [];
    const done = putWithProgress("https://s3.test/put", blob, "image/webp", (p) =>
      progress.push(p),
    );
    const xhr = last!;
    expect(xhr.method).toBe("PUT");
    expect(xhr.url).toBe("https://s3.test/put");
    expect(xhr.headers).toEqual({ "Content-Type": "image/webp" });
    expect(xhr.body).toBe(blob);
    xhr.upload.onprogress!({ lengthComputable: true, loaded: 1, total: 4 } as ProgressEvent);
    xhr.status = 200;
    xhr.onload!();
    await done;
    expect(progress).toEqual([0.25, 1]);
  });

  /** FAILURE CAUGHT: a 403 from S3 (expired URL) counts as uploaded, and the
   * register that follows fails with a confusing MEDIA_NOT_UPLOADED. */
  it("rejects on an S3 error status and on a network error", async () => {
    stubXhr();
    const refused = putWithProgress("u", new Blob(["a"]), "image/webp", () => {});
    last!.status = 403;
    last!.onload!();
    await expect(refused).rejects.toThrow("The upload failed");

    const dropped = putWithProgress("u", new Blob(["a"]), "image/webp", () => {});
    last!.onerror!();
    await expect(dropped).rejects.toThrow("The upload failed");
  });
});

describe("upload runner", () => {
  const image: Prepared = {
    kind: "image",
    blob: new Blob(["img"], { type: "image/webp" }),
    contentType: "image/webp",
    width: 1600,
    height: 1067,
  };
  const video: Prepared = {
    kind: "video",
    blob: new Blob(["vid-bytes"], { type: "video/mp4" }),
    contentType: "video/mp4",
    width: 640,
    height: 360,
    durationSeconds: 12,
    poster: { blob: new Blob(["p"], { type: "image/webp" }), contentType: "image/webp" },
  };

  function fakeDeps(prepared: Prepared) {
    let n = 0;
    const deps = {
      prepare: vi.fn(async () => prepared),
      requestUploadUrl: vi.fn(async (body: { kind: string; content_type: string }) => {
        n += 1;
        return {
          upload_url: `https://s3.test/put/${n}`,
          s3_key: `catalog-media/service/${OWNER}/${n}.${body.kind === "video" ? "mp4" : "webp"}`,
          public_url: `https://cdn.test/${n}`,
          expires_in: 900,
        };
      }),
      put: vi.fn<UploadDeps["put"]>(async () => {}),
      register: vi.fn(async () => row("new")),
    } satisfies UploadDeps;
    return deps;
  }

  function item(kind: "image" | "video", extra: Partial<UploadItem> = {}): UploadItem {
    return {
      id: "u1",
      file: file(
        kind === "video" ? "v.mp4" : "p.jpg",
        kind === "video" ? "video/mp4" : "image/jpeg",
      ),
      kind,
      phase: "queued",
      progress: 0,
      error: null,
      retryable: true,
      prepared: null,
      ...extra,
    };
  }

  /** FAILURE CAUGHT: the poster is uploaded but its key isn't sent (videos show
   * no poster in the app), or duration/size go missing from the register. */
  it("uploads a video's poster first, then registers both keys with the metadata", async () => {
    const deps = fakeDeps(video);
    await makeUploadRunner("service", OWNER, deps)(item("video"), () => {});
    expect(deps.requestUploadUrl.mock.calls.map(([body]) => body)).toEqual([
      {
        owner: "service",
        owner_id: OWNER,
        kind: "image",
        content_type: "image/webp",
        size_bytes: 1,
      },
      {
        owner: "service",
        owner_id: OWNER,
        kind: "video",
        content_type: "video/mp4",
        size_bytes: 9,
      },
    ]);
    expect(deps.put.mock.calls.map(([url, , type]) => [url, type])).toEqual([
      ["https://s3.test/put/1", "image/webp"],
      ["https://s3.test/put/2", "video/mp4"],
    ]);
    expect(deps.register).toHaveBeenCalledWith({
      owner: "service",
      owner_id: OWNER,
      kind: "video",
      s3_key: `catalog-media/service/${OWNER}/2.mp4`,
      poster_s3_key: `catalog-media/service/${OWNER}/1.webp`,
      width: 640,
      height: 360,
      duration_seconds: 12,
    });
  });

  it("registers a photo with its size after resizing", async () => {
    const deps = fakeDeps(image);
    const update = vi.fn();
    await makeUploadRunner("category", OWNER, deps)(item("image"), update);
    expect(deps.register).toHaveBeenCalledWith({
      owner: "category",
      owner_id: OWNER,
      kind: "image",
      s3_key: `catalog-media/service/${OWNER}/1.webp`,
      width: 1600,
      height: 1067,
    });
    expect(update.mock.calls.map(([patch]) => patch.phase).filter(Boolean)).toEqual([
      "preparing",
      "uploading",
      "registering",
    ]);
  });

  /** FAILURE CAUGHT: a retry reuses the first presigned URL and key (expired after
   * 900 s, or deleted by a refused register, or 409 ALREADY_REGISTERED), or
   * resizes the photo again for nothing. */
  it("on a retry asks for a new upload-url but reuses the prepared file", async () => {
    const deps = fakeDeps(image);
    const run = makeUploadRunner("service", OWNER, deps);
    await run(item("image", { prepared: image }), () => {});
    await run(item("image", { prepared: image }), () => {});
    expect(deps.prepare).not.toHaveBeenCalled();
    expect(deps.put.mock.calls.map(([url]) => url)).toEqual([
      "https://s3.test/put/1",
      "https://s3.test/put/2",
    ]);
  });
});

describe("upload queue", () => {
  // The queue's own default, the one MediaManager uses: never pass a limit here.
  function setup() {
    const runs = new Map<string, ReturnType<typeof deferred<AdminMediaRow>>>();
    const started: string[] = [];
    const uploaded: string[] = [];
    const queue = createUploadQueue({
      run: (entry) => {
        started.push(entry.file.name);
        const d = deferred<AdminMediaRow>();
        runs.set(entry.file.name, d);
        return d.promise;
      },
      onUploaded: (created) => uploaded.push(created.id),
    });
    const add = (...names: string[]) =>
      queue.add(names.map((name) => ({ file: file(name, "image/jpeg"), kind: "image" as const })));
    const byName = (name: string) => queue.items().find((entry) => entry.file.name === name);
    return { queue, runs, started, uploaded, add, byName };
  }

  /** FAILURE CAUGHT: the cap is dropped or off by one, so picking 10 files opens
   * 10 PUTs at once. */
  it("runs at most 3 uploads at a time, and starts the next as one ends", async () => {
    const q = setup();
    q.add("1", "2", "3", "4", "5");
    expect(q.started).toEqual(["1", "2", "3"]);
    q.runs.get("2")!.resolve(row("r2"));
    await flush();
    expect(q.started).toEqual(["1", "2", "3", "4"]);
    expect(q.uploaded).toEqual(["r2"]);
    expect(q.byName("2")).toBeUndefined();
  });

  /** FAILURE CAUGHT: a failed file stalls the pump, and the files behind it never
   * start (ticket: a failure "doesn't block the others"). */
  it("a failure frees its place and doesn't stop the others", async () => {
    const q = setup();
    q.add("1", "2", "3", "4");
    q.runs.get("1")!.reject(new Error("network"));
    await flush();
    expect(q.started).toEqual(["1", "2", "3", "4"]);
    expect(q.byName("1")).toMatchObject({ phase: "failed", retryable: true });
  });

  /** FAILURE CAUGHT: Retry is a no-op, or runs past the cap of 3. */
  it("Retry queues the file again behind the cap", async () => {
    const q = setup();
    q.add("1", "2", "3", "4");
    q.runs.get("1")!.reject(new Error("network"));
    await flush();
    q.queue.retry(q.byName("1")!.id);
    expect(q.byName("1")).toMatchObject({ phase: "queued", error: null });
    expect(q.started).toEqual(["1", "2", "3", "4"]);
    q.runs.get("4")!.resolve(row("r4"));
    await flush();
    expect(q.started).toEqual(["1", "2", "3", "4", "1"]);
  });

  it("keeps what preparing made across a failure, and forgets a removed file", async () => {
    const prepared = { kind: "image" } as Prepared;
    const queue = createUploadQueue({
      run: async (_entry, update) => {
        update({ prepared, phase: "uploading", progress: 0.5 });
        throw new Error("network");
      },
      onUploaded: () => {},
    });
    queue.add([{ file: file("a.jpg", "image/jpeg"), kind: "image" }]);
    await flush();
    const [failed] = queue.items();
    expect(failed).toMatchObject({ phase: "failed", prepared });
    queue.remove(failed.id);
    expect(queue.items()).toEqual([]);
  });
});
