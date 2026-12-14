/**
 * "Book again" row — surfaces services the user has completed before,
 * newest first, so a return visit is a two-tap flow.
 *
 * Zero backend cost: derived from the /bookings/ list that the profile and
 * bookings tabs already load. We take the unique set of services from
 * COMPLETED bookings and cap at eight (a full row of horizontally-
 * scrollable cards). Renders nothing when the user has no completed
 * bookings — showing an empty "Book again" strip on a new user's first
 * home visit would be a confusing negative-space signal.
 */
import { useMemo } from "react";
import { Repeat } from "lucide-react";
import { useBookings } from "@/hooks/useApi";
import { useServiceSheet } from "@/lib/service-sheet-context";
import { TilePrice } from "@/components/TilePrice";
import { NotifyMeButton } from "@/components/NotifyMeButton";
import { useTileComingSoonTap } from "@/hooks/useTileComingSoonTap";
import type { Service } from "@/lib/mock-data";

const MAX_CARDS = 8;

export function BookAgainRow() {
  const { data: bookings } = useBookings();

  // Reduce to unique services from completed bookings, preserving order so
  // the most recently completed sits first. Using a Map keyed by service.id
  // both dedupes and gives O(n) — the naive `filter + findIndex` version
  // is O(n²) which is fine at ten bookings but silently gets worse.
  const services = useMemo(() => {
    if (!bookings) return [];
    const byId = new Map<string, (typeof bookings)[number]["service"]>();
    for (const b of bookings) {
      if (b.status !== "COMPLETED") continue;
      if (!byId.has(b.service.id)) byId.set(b.service.id, b.service);
      if (byId.size >= MAX_CARDS) break;
    }
    return Array.from(byId.values());
  }, [bookings]);

  if (services.length === 0) return null;

  return (
    <section className="pb-3">
      <h2 className="flex items-center gap-2 px-4 pb-3 text-base font-semibold text-foreground">
        <Repeat className="h-4 w-4 text-primary" /> Book again
      </h2>
      <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto pl-4 scrollbar-none">
        {services.map((s) => (
          <BookAgainCard key={s.id} service={s} />
        ))}
        <div className="w-4 shrink-0" aria-hidden />
      </div>
    </section>
  );
}

/**
 * One card. Its own component so it can hold the SVC-419 tap hook.
 *
 * A `div role="button"`, as in ServiceCard, not a `<button>`: SVC-484's
 * Notify me is a button of its own inside the card, and a button can't hold
 * one. Enter / Space open it like a click.
 */
function BookAgainCard({ service: s }: { service: Service }) {
  const { openService } = useServiceSheet();
  const trackComingSoonTap = useTileComingSoonTap(s);
  const handleOpen = () => {
    trackComingSoonTap();
    openService(s.id);
  };
  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      handleOpen();
    }
  };
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={handleOpen}
      onKeyDown={handleKeyDown}
      className="pressable flex w-40 shrink-0 cursor-pointer snap-start flex-col justify-between rounded-2xl border border-border bg-card p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div>
        <p className="line-clamp-2 text-sm font-semibold text-foreground">{s.name}</p>
        {s.duration && <p className="mt-1 text-xs text-muted-foreground">{s.duration}</p>}
      </div>
      {/* SVC-415: `s` is the catalogue service (mapBooking's
          catalogueSrv), so this is today's price, not the past booking's. */}
      {/* One block, so justify-between keeps the price at the bottom. */}
      <div className="mt-3 flex flex-col items-start gap-1.5">
        <p>
          <TilePrice
            service={s}
            labelClassName="text-xs text-muted-foreground"
            priceClassName="text-sm font-bold text-primary"
            statusClassName="text-xs font-medium text-muted-foreground"
          />
        </p>
        {/* SVC-484: its own line; the enabled label can take two. */}
        <NotifyMeButton service={s} />
      </div>
    </div>
  );
}
