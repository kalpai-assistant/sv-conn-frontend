import { createFileRoute } from "@tanstack/react-router";
import { LocationBar } from "@/components/home/LocationBar";
import { InProgressBookingBanner } from "@/components/home/InProgressBookingBanner";
import { SearchBar } from "@/components/home/SearchBar";
import { HeroBanner } from "@/components/home/HeroBanner";
import { CategoryGrid } from "@/components/home/CategoryGrid";
import { PromoCarousel } from "@/components/home/PromoCarousel";
import { BookAgainRow } from "@/components/home/BookAgainRow";
import { PopularSection } from "@/components/home/PopularSection";
import { TrustStrip } from "@/components/TrustStrip";
import { cartPillPagePadding, useCartPillVisible } from "@/hooks/useCartPillVisible";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "EazyServ — Home Services at Your Doorstep" },
      {
        name: "description",
        content:
          "Book trusted home services — cleaning, plumbing, electrical, salon & more in Pune.",
      },
    ],
  }),
  component: HomePage,
});

function HomePage() {
  // Section order (SVC-529): search, then every category, then the festival
  // hero, trust strip, evergreen promos and returning-user shortcuts.
  //
  // HeroBanner is the top slot for festival / campaign artwork. Renders
  // nothing when no active-window banner is configured, so this slot has
  // zero cost outside of festival weeks.
  //
  // No category state at this level: a tile opens that category's
  // sub-category sheet (SVC-290). Home is a launchpad, not a filtered view of itself.
  //
  // `pb-20` here plus the shell's `pb-20` in __root clear the nav and the
  // cart pill (SVC-532); while the pill shows, `cartPillPagePadding` adds the
  // safe-area inset it sits on.
  const cartPill = useCartPillVisible();
  return (
    <div className="min-h-screen pb-20" style={cartPillPagePadding(cartPill)}>
      {/* One sticky block, not two: separate `sticky top-0` siblings would
          stack on each other. The banner renders nothing unless a booking is
          live, so Home doesn't shift for everyone else (SVC-389). */}
      <div className="sticky top-0 z-30">
        <LocationBar />
        <InProgressBookingBanner />
      </div>
      <SearchBar />

      {/* SVC-529: every category straight under search, no heading: the
          tiles say what they are. */}
      <CategoryGrid />

      <HeroBanner />

      {/* SVC-387: compact trust strip. Edge-to-edge band — the compact
          variant uses `border-y` only, so side rails would clash. Supersedes
          the old vertical TrustBar. */}
      <TrustStrip variant="compact" />

      <PromoCarousel />
      <BookAgainRow />
      <PopularSection />
    </div>
  );
}
