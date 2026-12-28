/**
 * Placeholder for a 3-column grid of category tiles: the sub-category sheet
 * and the provider's services picker both lay their categories out this way.
 *
 * Each cell is the loaded tile's shape, square art with its label under it, so
 * the page doesn't jump when the tiles arrive (SVC-559). The label is two
 * `text-xs` lines (`h-8`): real names take one to three, and the picker's three
 * rows come to the same height. Callers know how many tiles they expect and
 * their radius. They wrap it in a `LoadingRegion`; the picker puts its search
 * bar in the same region.
 */
import { Skeleton } from "@/components/ui/skeleton";

export function TileGridSkeleton({
  cells,
  radius = "rounded-xl",
  className = "",
}: {
  cells: number;
  radius?: "rounded-xl" | "rounded-2xl";
  className?: string;
}) {
  return (
    <div className={`grid grid-cols-3 gap-3 ${className}`}>
      {Array.from({ length: cells }, (_, i) => (
        <div key={i} data-testid="tile-skeleton">
          <Skeleton className={`aspect-square w-full ${radius}`} />
          <div
            data-testid="tile-skeleton-label"
            className="mt-1.5 flex h-8 flex-col items-center justify-around"
          >
            <Skeleton className="h-3 w-4/5" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}
