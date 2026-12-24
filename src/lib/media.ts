/**
 * SVC-544: which picture a service card or a category tile shows, and which
 * icon stands in when there is none.
 *
 * First hit wins:
 *   service photo → sub-category photo → sub-category art (bundled)
 *   → L1 photo → L1 art (bundled) → undefined (the card draws the icon)
 *
 * "Photo" is the first `image` in `media` (a video is skipped: its URL is an
 * mp4, never an <img src>). A missing `media` (a backend without SVC-542,
 * i.e. beta and production today) reads as empty. The bundled art comes back
 * with `art: true`, the only pictures that get `.catalog-art`.
 */
import type { LucideIcon } from "lucide-react";
import { catalogIcon } from "@/lib/catalog-icons";
import { categoryIcon } from "@/lib/category-icons";
import { categoryImage } from "@/lib/category-images";
import type { Category, Cover, Media, Service } from "@/lib/mock-data";
import { subcategoryImage } from "@/lib/subcategory-images";

/** The category fields the ladder reads. Partial: `mapService`'s callers may
 *  pass id + name only, and the ladder then stops at the service's own media. */
export type CoverCategory = Pick<Category, "id"> &
  Partial<Pick<Category, "slug" | "parentId" | "media">>;

/** The first image in `media`, as a cover, or undefined. */
function firstImage(media: readonly Media[] | undefined): Cover | undefined {
  const image = (media ?? []).find((m) => m.kind === "image");
  return image ? { src: image.url, alt: image.altText, art: false } : undefined;
}

function art(src: string | undefined): Cover | undefined {
  return src ? { src, alt: null, art: true } : undefined;
}

export function coverImage(
  service: Pick<Service, "categoryId" | "media">,
  categories: readonly CoverCategory[],
): Cover | undefined {
  const own = firstImage(service.media);
  if (own) return own;

  const cat = categories.find((c) => c.id === service.categoryId);
  if (!cat) return undefined;
  // A category with a parent is a sub-category (L2); one without is an L1,
  // and a service can be filed straight under an L1.
  const l2 = cat.parentId ? cat : undefined;
  const l1 = l2 ? categories.find((c) => c.id === l2.parentId) : cat;

  return (
    firstImage(l2?.media) ??
    art(l2?.slug ? subcategoryImage(l2.slug) : undefined) ??
    firstImage(l1?.media) ??
    art(l1?.slug ? categoryImage(l1.slug) : undefined)
  );
}

/** A category tile's picture: its photo, else its bundled art (L1 or L2). */
export function categoryCover(category: Pick<Category, "slug" | "media">): Cover | undefined {
  return (
    firstImage(category.media) ??
    art(categoryImage(category.slug)) ??
    art(subcategoryImage(category.slug))
  );
}

/** The placeholder icon for a service: its own icon_key, then its category's
 *  (curated slug, then the category's icon_key), then the fallback. Always an
 *  icon, so a card never needs a letter. */
export function serviceIcon(
  service: Pick<Service, "iconKey" | "categorySlug" | "categoryIconKey">,
): LucideIcon {
  return (
    catalogIcon(service.iconKey) ??
    categoryIcon(service.categorySlug ?? "", service.categoryIconKey)
  );
}
