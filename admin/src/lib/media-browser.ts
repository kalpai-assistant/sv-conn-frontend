/**
 * The browser half of preparing a file for upload (SVC-543): the only code that
 * touches canvas and <video>. jsdom has neither, so the unit tests fake this
 * module and e2e/catalog-media.spec.ts runs it in real Chromium.
 *
 * - A photo is always re-encoded to WebP at quality 0.82, scaled so its longest
 *   edge is at most 1600 px (never up). The size sent is the size after scaling.
 * - A video keeps its bytes. A hidden <video> reads its duration and size, and
 *   the frame at 1 s (or halfway, for a shorter clip) becomes a WebP poster.
 *
 * A browser that can't encode WebP (old Safari hands back PNG) gets JPEG at the
 * same quality instead; the backend takes either.
 */
import {
  MAX_IMAGE_BYTES,
  MediaFileError,
  WEBP_QUALITY,
  fitWithin,
  type MediaKind,
  type Prepared,
  type PreparedImage,
  type PreparedVideo,
} from "@/lib/catalog-media";

const VIDEO_TIMEOUT_MS = 20_000;

export function prepareFile(file: File, kind: MediaKind): Promise<Prepared> {
  return kind === "video" ? prepareVideo(file) : prepareImage(file);
}

async function encode(
  source: CanvasImageSource,
  width: number,
  height: number,
): Promise<{ blob: Blob; contentType: string }> {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new MediaFileError("This browser can't resize photos.");
  context.imageSmoothingQuality = "high";
  context.drawImage(source, 0, 0, width, height);
  const toBlob = (type: string) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, WEBP_QUALITY));
  const webp = await toBlob("image/webp");
  if (webp && webp.type === "image/webp") return { blob: webp, contentType: "image/webp" };
  const jpeg = await toBlob("image/jpeg");
  if (!jpeg) throw new MediaFileError("This browser can't resize photos.");
  return { blob: jpeg, contentType: "image/jpeg" };
}

export async function prepareImage(file: File): Promise<PreparedImage> {
  let bitmap: ImageBitmap;
  try {
    // Honours the EXIF rotation, so a phone photo isn't sideways.
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new MediaFileError(
      `${file.name} can't be read in this browser. Save it as a JPEG, PNG or WebP and add it again.`,
    );
  }
  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height);
    const { blob, contentType } = await encode(bitmap, width, height);
    if (blob.size > MAX_IMAGE_BYTES) {
      throw new MediaFileError(`${file.name} is still over 5 MB after resizing.`);
    }
    return { kind: "image", blob, contentType, width, height };
  } finally {
    bitmap.close();
  }
}

const unreadableVideo = (file: File) =>
  new MediaFileError(
    `${file.name} can't be played in this browser. Export it as an H.264 mp4 and add it again.`,
  );

/** Resolves on `event`, rejects on the element's error or after the timeout. */
function once(video: HTMLVideoElement, event: "loadeddata" | "seeked"): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => finish(new Error("timeout")), VIDEO_TIMEOUT_MS);
    const ok = () => finish(null);
    const failed = () => finish(new Error("error"));
    function finish(err: Error | null) {
      window.clearTimeout(timer);
      video.removeEventListener(event, ok);
      video.removeEventListener("error", failed);
      if (err) reject(err);
      else resolve();
    }
    video.addEventListener(event, ok);
    video.addEventListener("error", failed);
  });
}

export async function prepareVideo(file: File): Promise<PreparedVideo> {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  try {
    const loaded = once(video, "loadeddata");
    video.src = url;
    try {
      await loaded;
    } catch {
      throw unreadableVideo(file);
    }
    const { videoWidth, videoHeight, duration } = video;
    // A codec the browser can't decode (HEVC) can still give a duration, never a frame size.
    if (!videoWidth || !videoHeight || !Number.isFinite(duration) || duration <= 0) {
      throw unreadableVideo(file);
    }
    const seeked = once(video, "seeked");
    video.currentTime = Math.min(1, duration / 2);
    try {
      await seeked;
    } catch {
      throw unreadableVideo(file);
    }
    const size = fitWithin(videoWidth, videoHeight);
    const poster = await encode(video, size.width, size.height);
    return {
      kind: "video",
      blob: file,
      contentType: "video/mp4",
      width: videoWidth,
      height: videoHeight,
      durationSeconds: Math.max(1, Math.round(duration)),
      poster,
    };
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}
