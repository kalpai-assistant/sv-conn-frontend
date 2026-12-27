/**
 * SVC-544: the picture box of a service card or rail tile.
 *
 * Fills the box its caller sizes and rounds (`className`). With a cover it
 * shows the image; with none, or once the image fails to load, the branded
 * placeholder: the icon at 40 % of the box, text-primary on bg-accent. Never
 * a letter, never a broken-image glyph.
 *
 * `alt` is the media's alt_text, else empty: the card around it is named by
 * the service name already, so repeating it would be read twice.
 */
import { useState } from "react";
import type { LucideIcon } from "lucide-react";
import type { Cover } from "@/lib/mock-data";

export function MediaThumb({
  cover,
  icon: Icon,
  className = "",
}: {
  cover?: Cover;
  icon: LucideIcon;
  className?: string;
}) {
  // The src that failed, not a flag: a new src (a refetch after a re-upload)
  // gets its own try.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = cover !== undefined && cover.src !== failedSrc;

  return (
    <div
      data-media-thumb=""
      className={`flex items-center justify-center overflow-hidden bg-accent ${className}`}
    >
      {showImage ? (
        <img
          src={cover.src}
          alt={cover.alt ?? ""}
          loading="lazy"
          decoding="async"
          onError={() => setFailedSrc(cover.src)}
          className={`h-full w-full object-cover${cover.art ? " catalog-art" : ""}`}
        />
      ) : (
        <Icon aria-hidden="true" className="size-[40%] text-primary" />
      )}
    </div>
  );
}
