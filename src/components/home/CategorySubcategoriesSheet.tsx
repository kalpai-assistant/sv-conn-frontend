/**
 * SVC-290: the L1-tile → sub-categories picker.
 *
 * A user taps one of the seven illustrated L1 tiles on Home (Salon & Spa,
 * Cleaning & Pest Control, etc.); instead of a full-page navigation, this
 * sheet slides up showing the L1's sub-categories as an illustrated grid.
 * Tapping a sub-category closes the sheet and navigates to that L2's own
 * `/category/{slug}` — the existing services listing page, unchanged.
 *
 * Visually mirrors the old `SubCategoryPicker` (which used to render on
 * `/category/{L1-slug}` in Mode 1) — same 3-column grid of illustrated
 * tiles with the sub-cat name overlaid on a dark bottom gradient. This is
 * just that content, in a sheet, so the "pick a sub-category" step doesn't
 * cost a full page navigation.
 *
 * Mirrors AddAddressSheet's backdrop + slide-up motion pattern. Drag-to-
 * dismiss, backdrop tap, X button, and Android hardware back all close it.
 */
import { useEffect, useMemo } from "react";
import { motion } from "framer-motion";
import { Link } from "@tanstack/react-router";
import { X, PackageOpen } from "lucide-react";
import { LoadingRegion } from "@/components/skeletons/LoadingRegion";
import { TileGridSkeleton } from "@/components/skeletons/TileGridSkeleton";
import { useLockBodyScroll } from "@/hooks/useLockBodyScroll";
import { useDragDismiss } from "@/hooks/useDragDismiss";
import { pushBackInterceptor } from "@/lib/back-interceptor";
import { useCategories } from "@/hooks/useApi";
import { categoryIcon, categoryColor } from "@/lib/category-icons";
import { categoryCover } from "@/lib/media";
import { MediaThumb } from "@/components/MediaThumb";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";

interface CategorySubcategoriesSheetProps {
  categoryId: string;
  onClose: () => void;
}

export function CategorySubcategoriesSheet({
  categoryId,
  onClose,
}: CategorySubcategoriesSheetProps) {
  useLockBodyScroll(true);

  const { data: categories, isLoading, isError, refetch } = useCategories();

  const category = categories?.find((c) => c.id === categoryId);
  const subCategories = useMemo(() => {
    if (!categories) return [];
    return categories
      .filter((c) => c.parentId === categoryId)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [categories, categoryId]);

  // Hardware-back closes the sheet before the router pops the page underneath.
  useEffect(
    () =>
      pushBackInterceptor(() => {
        onClose();
        return true;
      }),
    [onClose],
  );

  const drag = useDragDismiss(onClose);

  return (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm"
      />
      <motion.div
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        exit={{ y: "100%" }}
        transition={{ type: "spring", damping: 25, stiffness: 200 }}
        {...drag}
        className="fixed bottom-0 left-0 right-0 z-50 mx-auto flex max-h-[85vh] max-w-md flex-col rounded-t-2xl border-t border-border bg-card shadow-xl safe-bottom"
      >
        {/* Drag handle — visual affordance for drag-to-dismiss. */}
        <div className="flex shrink-0 justify-center pt-3 pb-1">
          <div className="h-1 w-10 rounded-full bg-muted-foreground/30" />
        </div>

        <div className="flex h-12 shrink-0 items-center justify-between px-4">
          <h2 className="truncate text-base font-semibold text-foreground">
            {category?.name ?? "Categories"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 hover:bg-secondary"
            aria-label="Close"
          >
            <X className="h-5 w-5 text-muted-foreground" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto pb-6">
          {isLoading ? (
            <LoadingRegion>
              {/* One row: how many this category has isn't known yet. */}
              <TileGridSkeleton cells={3} radius="rounded-2xl" className="px-4 pt-2" />
            </LoadingRegion>
          ) : isError ? (
            <div className="px-4 py-8">
              <ErrorState message="Couldn't load categories." onRetry={refetch} />
            </div>
          ) : !category ? (
            // pb-8, not py-8: EmptyState brings its own pt-8 (SVC-536).
            <div className="px-4 pb-8">
              <EmptyState
                icon={<PackageOpen aria-hidden="true" className="size-8" />}
                title="This category doesn't exist."
              />
            </div>
          ) : subCategories.length === 0 ? (
            <div className="px-4 pb-8">
              <EmptyState
                icon={<PackageOpen aria-hidden="true" className="size-8" />}
                title={`No ${category.name.toLowerCase()} sub-categories yet`}
                description="We're adding more in your area soon."
              />
            </div>
          ) : (
            // 3-column grid of illustrated sub-cat tiles — matches the shape
            // the pre-SVC-290 SubCategoryPicker rendered on /category/{L1}.
            // Same fallback ladder for the tile: SVC-544 uploaded cover, then
            // the bundled WebP illustration, then the Lucide icon on a tinted
            // background if there's neither.
            // items-start: a photo tile (square + label under it) is taller
            // than a no-photo one, and must not stretch its neighbours.
            <div className="grid grid-cols-3 items-start gap-3 px-4 pt-2">
              {subCategories.map((sub) => {
                const cover = categoryCover(sub);
                const SubIcon = categoryIcon(sub.slug, sub.iconKey);
                const tint = categoryColor(sub.sortOrder);
                return (
                  <Link
                    key={sub.id}
                    to="/category/$slug"
                    params={{ slug: sub.slug }}
                    onClick={onClose}
                    className={
                      cover
                        ? "flex flex-col"
                        : "relative aspect-square overflow-hidden rounded-2xl border border-border"
                    }
                  >
                    {cover ? (
                      // SVC-536 V11: the label under the photo, not on it.
                      // Busy art behind a gradient made it hard to read; under
                      // the art it sits where a no-photo tile has it.
                      <>
                        {/* SVC-544: MediaThumb, so an upload that fails to
                            load falls back to the icon. Its alt is the media's
                            alt_text or empty; the label below names the link. */}
                        <span className="relative block aspect-square overflow-hidden rounded-2xl border border-border">
                          <MediaThumb
                            cover={cover}
                            icon={SubIcon}
                            className="absolute inset-0 h-full w-full"
                          />
                        </span>
                        <span className="mt-1.5 line-clamp-2 text-center text-xs font-medium leading-tight text-foreground">
                          {sub.name}
                        </span>
                      </>
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-card p-3">
                        <div
                          className="flex h-12 w-12 items-center justify-center rounded-xl"
                          style={{ backgroundColor: tint + "18" }}
                        >
                          <SubIcon className="h-5 w-5" style={{ color: tint }} />
                        </div>
                        <span className="text-center text-xs font-medium leading-tight text-foreground">
                          {sub.name}
                        </span>
                      </div>
                    )}
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </motion.div>
    </>
  );
}
