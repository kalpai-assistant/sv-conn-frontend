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
        {name}
      </span>
      {badge}
    </button>
  );
}
