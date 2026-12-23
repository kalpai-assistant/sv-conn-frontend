/**
 * Category picker on Home: every top-level category at once, in a 4-column
 * grid of image-first tiles with the name underneath (SVC-529).
 *
 * Replaces SVC-286's horizontal rail, which showed only ~2.5 of the 7
 * categories and hid the rest behind a swipe. The rail had itself replaced an
 * older 3-column grid that shrank the illustrations to 48 px icons in the
 * middle of a card; this grid keeps the rail's rule instead: the art fills
 * the whole square, and the icon is only for a category with no art yet.
 *
 * The name sits below the square, never on it, so it reads on any
 * illustration and in either theme without a gradient behind it. It is
 * never clamped: a 68 px tile can't fit "Miscellaneous" or "Improvement" on
 * one line at 12 px, so long words hyphenate (the page is `lang="en"`) and
 * `break-words` catches anything the WebView can't hyphenate.
 *
 * `sparse` (SVC-529 V9, decided by Home): fewer than 3 bookable services near
 * the customer, so Home drops its Popular rail and the grid takes the space
 * with 3 wider columns and `text-sm` names.
 *
 * Only `parentId === null` categories: sub-categories open in the sheet a
 * tile opens (SVC-290).
 */
import { useCategories } from "@/hooks/useApi";
import { ErrorState } from "@/components/ErrorState";
import { LoadingRegion } from "@/components/skeletons/LoadingRegion";
import { categoryIcon } from "@/lib/category-icons";
import { categoryImage } from "@/lib/category-images";
import { useCategorySheet } from "@/lib/category-sheet-context";

const SKELETON_TILES = 8;

export function CategoryGrid({ sparse = false }: { sparse?: boolean }) {
  const { data: categories, isLoading, isError, refetch } = useCategories();
  const { openCategory } = useCategorySheet();

  const gridClass = `grid ${sparse ? "grid-cols-3" : "grid-cols-4"} items-start gap-3 px-4 pb-4`;

  if (isLoading) {
    return (
      <LoadingRegion className={gridClass}>
        {Array.from({ length: SKELETON_TILES }, (_, i) => (
          <div key={i} className="aspect-square animate-pulse rounded-xl bg-border" />
        ))}
      </LoadingRegion>
    );
  }

  // Ahead of the empty check: returning nothing on a failed load makes the
  // picker vanish, which reads as a rendering bug rather than an outage.
  if (isError) {
    return <ErrorState message="Couldn't load categories." onRetry={refetch} />;
  }

  const level1 = (categories ?? [])
    .filter((c) => c.parentId === null)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  if (level1.length === 0) return null;

  return (
    <div className={gridClass}>
      {level1.map((cat) => {
        // E4-3: use category.media[0] when present
        const image = categoryImage(cat.slug);
        const Icon = categoryIcon(cat.slug, cat.iconKey);
        return (
          <button
            key={cat.id}
            type="button"
            onClick={() => openCategory(cat.id)}
            className="pressable flex min-w-0 flex-col items-center rounded-xl text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
                sparse ? "text-sm" : "text-xs"
              }`}
            >
              {cat.name}
            </span>
          </button>
        );
      })}
    </div>
  );
}
