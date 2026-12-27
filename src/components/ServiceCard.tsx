import { Clock } from "lucide-react";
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

/**
 * A service as a full-width row, for vertical lists (the L2 category page).
 * `home/ServiceCardCompact` is the fixed-width variant for horizontal rails.
 *
 * SVC-290: card tap opens the service bottom sheet on top of the current
 * page instead of navigating to a detail page. The right-side `QuickAdd`
 * pill adds the service to the cart directly (Blinkit / Zomato pattern),
 * skipping the sheet — users who want a specific variant open the sheet
 * from the card body; users who know what they want add and move on.
 *
 * Rendered as a `<div>` with a role + onClick rather than a `<button>` so
 * the nested QuickAdd stepper (its own set of buttons) does not violate
 * the "no interactive descendants of a button" rule the HTML spec sets.
 *
 * Deliberately carries no rating. It previously rendered a hardcoded "4.8 ★"
 * and "Qualified Professionals" on every service regardless of what it was —
 * the exact thing docs/WIREFRAMES.md forbids under "Social-proof rule (do not
 * violate)": ratings and review counts are rendering placeholders, never
 * hardcoded values. There is no rating data in the catalogue to put here, so
 * the row shows what is true — category, duration, starting price.
 *
 * SVC-388: the one piece of social proof it does carry is the latest real
 * review quote, as a full-width line under the row, when the backend has
 * one. Rows in a vertical list need not match each other's height, so a
 * service without a snippet simply ends after the row.
 *
 * SVC-544: text on the left (name, duration, price), the 80 px cover on the
 * right with ADD riding over its bottom edge. No category subtitle (the spec
 * drops it). The rating chip in the spec is not built: `GET /services` sends
 * no rating yet.
 */
export function ServiceCard({ service }: { service: Service }) {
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

  // SVC-399: this tile is the source of the service-hero shared transition
  // into the sheet's ServiceBanner. Pair stays via `service-hero-${id}`;
  // reduced-motion drops the layoutId and the sheet opens with its own
  // slide-up only.
  const reduceMotion = useReducedMotion();
  const layoutId = reduceMotion ? undefined : serviceHeroLayoutId(service.id);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={handleOpen}
      onKeyDown={handleKeyDown}
      className="flex cursor-pointer flex-col gap-2 rounded-xl border border-border/50 bg-card p-3 shadow-sm"
    >
      <div className="flex gap-3">
        <div className="flex min-w-0 flex-1 flex-col justify-center gap-1" data-card-column="left">
          {/* SVC-415: two lines, not one, so long names still read. */}
          <h3 className="line-clamp-2 break-words text-base font-semibold leading-tight text-foreground">
            {service.name}
          </h3>
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <Clock className="h-3 w-3" />
            {service.duration}
          </div>
          {/* SVC-415: "from ₹X" at the customer's point. With no price
              (SVC-485) this renders nothing. The compare-at price (SVC-546)
              goes after it in this row. */}
          <TilePrice
            service={service}
            show="price"
            className="flex flex-wrap items-baseline gap-1"
            labelClassName="text-xs text-muted-foreground"
            priceClassName="text-sm font-semibold tabular-nums text-primary"
          />
        </div>
        <div className="flex shrink-0 flex-col items-center" data-card-column="right">
          {/* -mb-3 pulls ADD 12 px up over the picture's bottom edge;
              relative z-10 paints it on top. min-h-3 gives the 12 px back
              when ADD renders nothing (unbookable, unpriced), so the
              picture doesn't hang over the status row below. bg-card
              rounded-lg is an opaque base for ADD: its own fill is
              bg-primary/5 (5 % alpha), which let the picture show through
              the overlap. The base sits here, not in QuickAddButton, so its
              other callers keep their look. */}
          <motion.div layoutId={layoutId} className="-mb-3 h-20 w-20 overflow-hidden rounded-lg">
            <MediaThumb
              cover={service.cover}
              icon={serviceIcon(service)}
              className="h-full w-full"
            />
          </motion.div>
          <div className="relative z-10 min-h-3 rounded-lg bg-card">
            <QuickAddButton service={service} />
          </div>
        </div>
      </div>
      {/* SVC-485: "No pros online right now" / "Coming soon" on its own line
          under the row, full width, so it never has to wrap. */}
      <TilePrice
        service={service}
        show="status"
        className="-mt-1 block truncate"
        statusClassName="text-xs text-muted-foreground"
      />
      {/* SVC-484: under the status, its own tap target. Its own
          line, not the status row: "Notify me enabled — tap to cancel" next
          to "No pros online right now" doesn't fit one row on a phone. */}
      <NotifyMeButton service={service} className="-mt-1 self-start" />
      <ReviewSnippetLine snippet={service.reviewSnippet} />
    </div>
  );
}
