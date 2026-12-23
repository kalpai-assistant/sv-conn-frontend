/**
 * One top-level category as an image-first tile: the art fills a square, the
 * name sits below it (SVC-529). Shared by Home's grid and the SP services
 * picker (SVC-540), so both sides of the catalogue look the same.
 *
 * The name is never clamped and never laid over the art: long words hyphenate
 * and `break-words` catches what the WebView can't. The icon is only for a
 * category with no art yet. `badge` (the picker's subscription count) sits in
 * the top-right corner; without one the tile is exactly Home's.
 */
import type { ReactNode } from "react";
import { categoryIcon } from "@/lib/category-icons";
import { categoryImage } from "@/lib/category-images";

const MIN_LETTERS = 10;
const MIN_SIDE = 4;
// A word as letters with optional punctuation around it ("Electrician,").
// Letters only: a word with digits, marks (Devanagari) or inner punctuation
// doesn't match and is left alone.
const WORD = /^(\P{L}*)(\p{L}+)(\P{L}*)$/u;

/**
 * The label with a soft hyphen near the middle of each word of 10+ letters
 * (SVC-529 F1). Chromium's `hyphens: auto` skips capitalised words, so a word
 * too long for the tile fell to `break-words` and split mid-letter
 * ("Miscellaneou / s"). A soft hyphen shows only where the line breaks, so a
 * word that fits looks the same.
 *
 * The hyphen is drawn by CSS (`::before` content), in an empty aria-hidden
 * span between two text nodes, so it is never in the DOM text: the button's
 * accessible name, the label's text and `textContent` all stay the plain
 * name. A word that already has a break (`-`, `/`, a soft hyphen) is left
 * alone.
 */
function hyphenate(name: string): ReactNode[] {
  return name.split(/(\s+)/).flatMap((token, i): ReactNode[] => {
    const m = WORD.exec(token);
    if (!m || /[-/\u00AD]/.test(token) || m[2].length < MIN_LETTERS) return [token];
    const [, before, word, after] = m;
    const at = Math.min(Math.max(Math.floor(word.length / 2), MIN_SIDE), word.length - MIN_SIDE);
    return [
      before + word.slice(0, at),
      // U+00AD as generated content. A JSX attribute, not a JS string: the
      // backslash must reach Tailwind's source scan as one character.
      <span key={i} aria-hidden="true" data-shy="" className="before:content-['\00ad']" />,
      word.slice(at) + after,
    ];
  });
}

export function CategoryTile({
  name,
  slug,
  iconKey,
  onClick,
  labelSize = "xs",
  badge,
}: {
  name: string;
  slug: string;
  iconKey?: string | null;
  onClick: () => void;
  labelSize?: "xs" | "sm";
  badge?: ReactNode;
}) {
  // E4-3: use category.media[0] when present
  const image = categoryImage(slug);
  const Icon = categoryIcon(slug, iconKey);
  return (
    <button
      type="button"
      onClick={onClick}
      className={`${badge ? "relative " : ""}pressable flex min-w-0 flex-col items-center rounded-xl text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`}
    >
      <span className="flex aspect-square w-full items-center justify-center overflow-hidden rounded-xl bg-accent">
        {image ? (
          // alt="": the name below is the button's accessible name.
          <img
            src={image}
            alt=""
            className="h-full w-full object-cover"
            loading="eager"
            decoding="async"
          />
        ) : (
          <Icon aria-hidden="true" className="h-7 w-7 text-primary" />
        )}
      </span>
      <span
        className={`mt-1.5 w-full font-medium text-foreground break-words hyphens-auto ${
          labelSize === "sm" ? "text-sm" : "text-xs"
        }`}
      >
        {hyphenate(name)}
      </span>
      {badge}
    </button>
  );
}
