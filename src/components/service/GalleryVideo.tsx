/**
 * SVC-545: one video slide of the service-sheet gallery.
 *
 * - Plays muted and looped only while at least 60 % of it is on screen, and
 *   pauses otherwise. The observer's root is the viewport, which clips by
 *   every scrolling ancestor, so both a swipe in the gallery and a scroll of
 *   the sheet body count.
 * - No `autoPlay` attribute in any mode: the observer is the only thing that
 *   starts it. `muted` is set on the element before each `play()`, because
 *   React doesn't reliably reflect the `muted` prop as an attribute and an
 *   unmuted play is refused by the WebView's autoplay policy.
 * - Under reduced motion it never starts by itself: the poster with a centred
 *   play button, which plays on tap. Swiped away, it pauses and the button
 *   returns; nothing resumes on its own.
 * - A refused `play()` (power saving, autoplay policy) falls back to the same
 *   poster + button. A load error falls back to the placeholder, or to
 *   `fallback` when the caller gives one (the old banner video: SVC-560).
 * - Without a poster, `fallback` also covers the video while the play button
 *   waits, and a blank poster holds the gap before the first frame: Android
 *   WebView would draw its own grey play picture there (device pass F1).
 * - Unmount (sheet closed, service swapped) pauses and disconnects.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Play, type LucideIcon } from "lucide-react";
import { MediaThumb } from "@/components/MediaThumb";
import { useT } from "@/i18n/LanguageProvider";
import type { Media } from "@/lib/mock-data";

const VISIBLE = 0.6;
/** One transparent pixel. */
const BLANK_POSTER =
  "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

export function GalleryVideo({
  video,
  icon,
  reduceMotion,
  fallback,
}: {
  video: Pick<Media, "url" | "posterUrl">;
  icon: LucideIcon;
  reduceMotion: boolean;
  /** Shown instead of the placeholder when the video fails to load, and behind
   *  the play button when it has no poster. */
  fallback?: ReactNode;
}) {
  const { t } = useT();
  const ref = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const [showPlay, setShowPlay] = useState(reduceMotion);

  const start = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.muted = true;
    el.defaultMuted = true;
    let attempt: Promise<void> | undefined;
    try {
      attempt = el.play();
    } catch {
      setShowPlay(true);
      return;
    }
    // Older WebViews return undefined rather than a promise.
    if (attempt)
      attempt.then(
        () => setShowPlay(false),
        () => setShowPlay(true),
      );
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    el.muted = true;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        if (!entry) return;
        if (entry.isIntersecting && entry.intersectionRatio >= VISIBLE) {
          // Reduced motion (also when it turns on mid-play: the cleanup
          // below has just paused it): the button, so it can still start.
          if (!reduceMotion) start();
          else setShowPlay(true);
        } else {
          el.pause();
          if (reduceMotion) setShowPlay(true);
        }
      },
      { threshold: [0, VISIBLE] },
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      el.pause();
    };
  }, [reduceMotion, start, failed]);

  if (failed && !fallback) return <MediaThumb icon={icon} className="h-full w-full" />;

  return (
    <div className="relative h-full w-full bg-accent">
      {!failed && (
        <video
          ref={ref}
          src={video.url}
          poster={video.posterUrl ?? BLANK_POSTER}
          muted
          loop
          playsInline
          preload="metadata"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover object-top"
        />
      )}
      {/* One slot for both cases, so a failure behind the button keeps the picture. */}
      {(failed || (showPlay && !video.posterUrl)) && fallback}
      {!failed && showPlay && (
        <button
          type="button"
          onClick={() => {
            setShowPlay(false);
            start();
          }}
          aria-label={t("serviceSheet.gallery.play")}
          className="absolute left-1/2 top-1/2 flex size-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-background/80 text-foreground shadow-lg"
        >
          <Play aria-hidden="true" className="size-5 fill-current" />
        </button>
      )}
    </div>
  );
}
