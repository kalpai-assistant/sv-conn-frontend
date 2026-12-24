/**
 * SVC-544: the picture box every service card and rail tile draws.
 *
 * With a cover it shows the image; with none, or when the image fails to
 * load, it shows the branded placeholder (the icon in text-primary on
 * bg-accent) and never a letter or a broken-image glyph.
 */
import { describe, expect, it } from "vitest";
import { fireEvent, render } from "@testing-library/react";
import { Wrench } from "lucide-react";
import { MediaThumb } from "@/components/MediaThumb";

const PHOTO = { src: "https://cdn.test/sp.webp", alt: "Fan on a ceiling", art: false };
const ART = { src: "/images/subcategories/plumber.webp", alt: null, art: true };

const thumb = (c: HTMLElement) => c.querySelector<HTMLElement>("[data-media-thumb]")!;

describe("MediaThumb", () => {
  // FAILURE CAUGHT: a service with no picture rendering a grey block or a
  // letter instead of the brand placeholder (Acceptance: no letters anywhere).
  it("without a cover: the icon in text-primary on bg-accent, and no text", () => {
    const { container } = render(<MediaThumb icon={Wrench} className="h-20 w-20" />);
    const box = thumb(container);
    expect(box).toHaveClass("bg-accent");
    expect(box.querySelector("img")).toBeNull();
    const svg = box.querySelector("svg")!;
    expect(svg).toHaveClass("lucide-wrench", "text-primary");
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(box.textContent).toBe("");
  });

  // FAILURE CAUGHT: a cover whose URL 404s (object deleted, bucket policy)
  // leaving the browser's broken-image glyph on the card.
  it("an image that fails to load falls back to the placeholder", () => {
    const { container } = render(<MediaThumb cover={PHOTO} icon={Wrench} />);
    const img = thumb(container).querySelector("img")!;
    expect(img).toHaveAttribute("src", PHOTO.src);
    fireEvent.error(img);
    expect(thumb(container).querySelector("img")).toBeNull();
    expect(thumb(container).querySelector("svg")).toHaveClass("lucide-wrench");
  });

  // FAILURE CAUGHT: the failed state sticking, so a later good URL (a refetch
  // after the admin re-uploads) still shows the placeholder.
  it("a new cover after a failure shows the new image", () => {
    const { container, rerender } = render(<MediaThumb cover={PHOTO} icon={Wrench} />);
    fireEvent.error(thumb(container).querySelector("img")!);
    rerender(<MediaThumb cover={{ ...PHOTO, src: "https://cdn.test/new.webp" }} icon={Wrench} />);
    expect(thumb(container).querySelector("img")).toHaveAttribute(
      "src",
      "https://cdn.test/new.webp",
    );
  });

  // FAILURE CAUGHT: an uploaded photo without its alt_text (lost
  // description), or a fallback alt that repeats the card's name, which
  // screen readers then read twice (tracking Q-B: alt="" without alt_text).
  it("alt is the media's alt_text, else empty", () => {
    const { container, rerender } = render(<MediaThumb cover={PHOTO} icon={Wrench} />);
    expect(thumb(container).querySelector("img")).toHaveAttribute("alt", "Fan on a ceiling");
    rerender(<MediaThumb cover={{ ...PHOTO, alt: null }} icon={Wrench} />);
    expect(thumb(container).querySelector("img")).toHaveAttribute("alt", "");
  });

  // FAILURE CAUGHT: the multiply / darken blend meant for the white-backed
  // bundled PNGs landing on an uploaded photo (muddy photos), or missing on
  // the art (white glare squares in dark mode, V12).
  it("only bundled art gets .catalog-art; the image loads lazily and covers the box", () => {
    const { container, rerender } = render(<MediaThumb cover={ART} icon={Wrench} />);
    const art = thumb(container).querySelector("img")!;
    expect(art).toHaveClass("catalog-art", "h-full", "w-full", "object-cover");
    expect(art).toHaveAttribute("loading", "lazy");
    expect(art).toHaveAttribute("decoding", "async");
    rerender(<MediaThumb cover={PHOTO} icon={Wrench} />);
    expect(thumb(container).querySelector("img")).not.toHaveClass("catalog-art");
  });
});
