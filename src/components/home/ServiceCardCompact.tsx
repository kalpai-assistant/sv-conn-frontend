/**
 * A service as a fixed-width card for the horizontal rail on Home.
 *
 * Distinct from `ServiceCard`, which is the full-width row used wherever a
 * vertical list is the right shape (the category page). This one trades the
 * description for a smaller footprint so several fit on screen at once.
 *
 * SVC-290: card tap opens the service bottom sheet on top of Home rather
 * than navigating away. The compact QuickAdd pill floats over the top-right
 * of the image so users can add straight from the rail (Blinkit / Zomato
 * pattern) without opening the sheet.
 *
 * Rendered as a `<div>` with a role + onClick rather than a `<button>` so
 * the nested QuickAdd stepper (its own set of buttons) does not violate
 * the "no interactive descendants of a button" rule the HTML spec sets.
 *
 * Carries no rating. The list API has no rating data, and inventing one is
 * exactly what the social-proof rule in docs/WIREFRAMES.md forbids.
 *
 * SVC-388: under the name sits the latest real review quote, when the
 * backend has one. Rail cards stretch to the tallest card in the row and the
 * price is pinned with `mt-auto`, so a card without a snippet stays the same
 * height as its neighbours — the gap lands above the price.
 *
 * SVC-544: a square cover on top (photo, bundled art, or the branded icon
 * placeholder, never a letter), then the name and the price. The category
 * subtitle and the duration row are dropped, as the spec lays the tile out.
 * The rating chip in the spec is not built: `GET /services` sends no rating.
 */
import { motion, useReducedMotion } from "framer-motion";
import type { Service } from "@/lib/mock-data";
import { useServiceSheet } from "@/lib/service-sheet-context";
import { QuickAddButton } from "@/components/service/QuickAddButton";
import { TilePrice } from "@/components/TilePrice";
import { NotifyMeButton } from "@/components/NotifyMeButton";
import { useTileComingSoonTap } from "@/hooks/useTileComingSoonTap";
import { serviceHeroLayoutId } from "@/lib/shared-hero";
import { ReviewSnippetLine } from "@/components/service/ReviewSnippetLine";
import { MediaThumb } from "@/components/MediaThumb";
import { serviceIcon } from "@/lib/media";

export function ServiceCardCompact({ service }: { service: Service }) {
  const { openService } = useServiceSheet();

  // SVC-419: every activation (tap, Enter, Space) on an offline or
  // coming-soon tile sends one event. ADD stops propagation, so it sends its own.
  const trackComingSoonTap = useTileComingSoonTap(service);
  const handleOpen = () => {
    trackComingSoonTap();
    openService(service.id);
  };
  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      handleOpen();
    }
  };

  // SVC-399: this image tile is the source of the service-hero shared
  // transition into the sheet's ServiceBanner. Paired on `service-hero-${id}`;
  // reduced-motion skips the layoutId so there's no morph.
  const reduceMotion = useReducedMotion();
  const layoutId = reduceMotion ? undefined : serviceHeroLayoutId(service.id);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={handleOpen}
      onKeyDown={handleKeyDown}
      className="pressable flex w-40 shrink-0 cursor-pointer snap-start flex-col overflow-hidden rounded-xl border border-border bg-card"
    >
      <motion.div layoutId={layoutId} className="relative w-full">
        {/* SVC-430: the service's icon_key, else its category's icon. */}
        <MediaThumb
          cover={service.cover}
          icon={serviceIcon(service)}
          className="aspect-square w-full rounded-xl"
        />
        {/* Quick-add pill anchored to the top-right of the image area, the
            same slot Blinkit and Zomato use for their inline ADD. Compact
            variant so it does not crowd the ~90px tile. bg-card rounded-lg
            is an opaque base: the button's own fill is bg-primary/5, so over
            a photo the "+" sank into the picture. Here, not in
            QuickAddButton, so its other callers keep their look. */}
        <div className="absolute right-2 top-2 rounded-lg bg-card">
          <QuickAddButton service={service} compact />
        </div>
      </motion.div>

      <div className="flex flex-1 flex-col gap-1 p-3">
        {/* Two lines then ellipsis: service names run long ("Toilet Cleaning
            (Commercial)") and a single line truncates most of them away. */}
        <h3 className="line-clamp-2 text-sm font-semibold leading-tight text-foreground">
          {service.name}
        </h3>
        <ReviewSnippetLine snippet={service.reviewSnippet} />
        {/* SVC-415: "from ₹X" at the customer's point, or the status, which
            may wrap to two lines on this narrow card. The compare-at price
            (SVC-546) goes after it. */}
        <p className="mt-auto pt-1 text-xs text-muted-foreground">
          <TilePrice
            service={service}
            priceClassName="text-sm font-semibold tabular-nums text-primary"
          />
        </p>
        {/* SVC-484: its own line, so the status line above never wraps for it.
            The enabled label can take two lines on this narrow card. */}
        <NotifyMeButton service={service} className="self-start" />
      </div>
    </div>
  );
}
