/**
 * Placeholder matching `ServiceCard` — the full-width row used on category
 * pages. SVC-544: text on the left (two-line title, duration, price), the
 * 80 px cover on the right with the ADD button overlapping its bottom edge.
 */
import { Skeleton } from "@/components/ui/skeleton";

export function ServiceCardSkeleton() {
  return (
    <div className="flex gap-3 rounded-xl border border-border/50 bg-card p-3">
      <div className="flex flex-1 flex-col justify-center gap-1.5">
        <Skeleton className="h-4 w-4/5" />
        <Skeleton className="h-4 w-3/5" />
        <Skeleton className="h-3 w-1/4" />
        <Skeleton className="h-4 w-1/3" />
      </div>
      <div className="flex shrink-0 flex-col items-center">
        <Skeleton className="-mb-3 h-20 w-20 rounded-lg" />
        <Skeleton className="relative z-10 h-9 w-16 rounded-lg" />
      </div>
    </div>
  );
}
