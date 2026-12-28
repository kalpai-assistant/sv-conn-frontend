/**
 * SVC-290: the service detail as a bottom sheet.
 *
 * Previously a dedicated `/service/$serviceId` route. The route still exists
 * as a redirect for shared deep-links (see `routes/service.$serviceId.tsx`),
 * but the primary path is now a card tap that slides this sheet up over
 * whatever page the user is on — Home, category listing, search results.
 *
 * Add-to-cart is the ONLY affordance that puts something in the cart. Card
 * taps used to be ambiguous ("did I open the service or add it?"); a card is
 * now purely a preview trigger, and the button in here is the commit.
 *
 * SVC-416: the button opens the pro-selection sheet for the picked variant,
 * and the line lands when an SP is picked there. This sheet stays open
 * underneath and turns its CTA into "Added to your cart / Go to cart". A
 * dismissed pro sheet leaves it as it was.
 *
 * SVC-292 layers the three related-services sections below the trust
 * statements: "You might also like" (cross-domain hook rail), "Add these
 * too" (obvious same-context upsell rail), "More like this" (similar
 * services list). Rails use `ServiceCardCompact`; list uses `ServiceCard`.
 * Every entry taps to `openService(newId)` — no sheet stack, the sheet's
 * body swaps to the new service. `useEffect` on `serviceId` change resets
 * the scroll position + variant selection so the swap reads as a fresh
 * detail view.
 *
 * Mirrors AddAddressSheet's backdrop + slide-up motion pattern rather than
 * the shadcn Sheet primitive because that pattern is what the app's other
 * sheets (Coupons, SlotPicker, AddressPicker, Search) already look like.
 * Drag-to-dismiss is real: framer-motion's `drag="y"` with a downward-only
 * constraint. Backdrop tap + hardware back also close it.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { motion } from "framer-motion";
import { useNavigate } from "@tanstack/react-router";
import { X, Clock, Check, Star } from "lucide-react";
import { TrustStrip } from "@/components/TrustStrip";
import { Badge } from "@/components/ui/badge";
import { ServiceSheetSkeleton } from "@/components/skeletons/ServiceSheetSkeleton";
import { useLockBodyScroll } from "@/hooks/useLockBodyScroll";
import { useDragDismiss } from "@/hooks/useDragDismiss";
import { useAvailableServices, useTileState } from "@/hooks/useTileState";
import { defaultVariantId } from "@/lib/tile-price-state";
import { pushBackInterceptor } from "@/lib/back-interceptor";
import { useCategories, useServices, useServiceDetail } from "@/hooks/useApi";
import { useServiceReviews } from "@/hooks/useServiceReviews";
import type { UI_RelatedServiceEntry } from "@/hooks/useApi";
import { useCart } from "@/lib/cart-context";
import { useProSelection } from "@/lib/pro-selection-context";
import type { Service } from "@/lib/mock-data";
import { VariantPicker } from "@/components/service/VariantPicker";
import { ServiceBanner } from "@/components/service/ServiceBanner";
import { IncludedExcludedSection } from "@/components/service/IncludedExcludedSection";
import { RichStepsSection } from "@/components/service/RichStepsSection";
import { BeforeAfterSection } from "@/components/service/BeforeAfterSection";
import { FAQSection } from "@/components/service/FAQSection";
import { ReviewSnippetsSection } from "@/components/service/ReviewSnippetsSection";
import { ErrorState } from "@/components/ErrorState";
import { ServiceCard } from "@/components/ServiceCard";
import { ServiceCardCompact } from "@/components/home/ServiceCardCompact";
import { TilePrice } from "@/components/TilePrice";
import { NotifyMeButton } from "@/components/NotifyMeButton";
import { ServiceDescription } from "@/components/service/ServiceDescription";
import { SectionChips } from "@/components/service/SectionChips";
import { sectionChips, type SectionFlags, type SectionKey } from "@/lib/section-chips";

interface ServiceSheetProps {
  serviceId: string;
  onClose: () => void;
}

export function ServiceSheet({ serviceId, onClose }: ServiceSheetProps) {
  useLockBodyScroll(true);

  const navigate = useNavigate();
  const { data: services, isLoading, isError, refetch } = useServices();
  const { data: categories } = useCategories();
  const { data: detail } = useServiceDetail(serviceId);
  // SVC-548: the Reviews section renders only with a real snippet, and its
  // chip reads the same answer (the same hook as the section itself).
  const reviews = useServiceReviews(serviceId);
  const hasReviews = !!reviews.snippet;
  const related = detail?.related;
  const service = services?.find((s) => s.id === serviceId);
  const cart = useCart();
  const { openProSelection } = useProSelection();

  // Undefined until the catalogue resolves, then defaulted to the first
  // variant in render. Deliberately not seeded from `service` in an effect:
  // the service arrives asynchronously, and a null-selection render would
  // flash the CTA with no price.
  const [selectedVariantId, setSelectedVariantId] = useState<string | undefined>(undefined);

  // Reset per-service state when the sheet swaps (SVC-292 — tapping a
  // related-service card calls openService(newId) which re-renders this
  // component with a new prop). Without this the second service opens with
  // the first service's variant pre-selected and scrolled halfway down.
  const bodyRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setSelectedVariantId(undefined);
    bodyRef.current?.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [serviceId]);

  // Android hardware back closes the sheet before the router pops the page
  // underneath. Push-then-cleanup keeps this scoped to the mounted lifetime;
  // last-registered wins in `runBackInterceptors`, so a sheet on top of a
  // sheet still claims back first.
  useEffect(
    () =>
      pushBackInterceptor(() => {
        onClose();
        return true;
      }),
    [onClose],
  );

  const variants = service?.variants ?? [];
  // SVC-496: the header's own from-prices row (same point, same query as
  // TilePrice), so the option rows and the header come from one response.
  const { row: fromPrices, state: tileState } = useTileState(
    service ?? { id: serviceId, price: 0 },
  );
  // The pick while it's still selectable, else the first option a pro prices,
  // else the first option. Recomputed each render, so a greyed first option
  // stops being the default as soon as from-prices arrives.
  const defaultId = defaultVariantId(variants, selectedVariantId, fromPrices);
  const selectedVariant = variants.find((v) => v.id === defaultId) ?? variants[0];

  // Cart holds at most one line per service (uix_booking_item_service). Three
  // CTA states: not added, added with THIS variant, added with a different one.
  const cartLine = service ? cart.items.find((i) => i.serviceId === service.id) : undefined;
  const inCart = !!cartLine && cartLine.variantId === selectedVariant?.id;
  const inCartAsOtherVariant = !!cartLine && cartLine.variantId !== selectedVariant?.id;

  // SVC-555: nobody covers this address (Coming soon), so there is no pro to
  // choose and Notify me is the action. Not isTileUnbookable: that is also true
  // for "No pros online right now", where pros do cover the address.
  const showFooter = inCart || tileState.kind !== "coming-soon";

  // SVC-416: no price on the CTA. The customer pays the price of the SP they
  // pick, not the variant's platform price, so a ₹ here would be wrong the
  // moment they pick (the bait-and-switch SVC-415 warns about). The option
  // rows above show each option's own "from ₹X" from the pros (SVC-496), and
  // fall back to the platform price only when from-prices has no row.
  //
  // The SVC-398 haptic moved into the pro sheet, where the line lands.
  const handleChoosePro = () => {
    if (!service || !selectedVariant) return;
    openProSelection(service, selectedVariant.id);
  };

  const handleGoToCart = () => {
    onClose();
    void navigate({ to: "/cart" });
  };

  // Drag-to-dismiss. The heuristic + bindings live in `useDragDismiss`
  // (SVC-391) so every drag-dismissible sheet shares the same feel.
  const drag = useDragDismiss(onClose);

  // SVC-533: the one answer to "does this section render", read by both the
  // chip row and the section mounts below. FAQ is always true: FAQSection
  // falls back to generic questions when the service has none.
  const sections: SectionFlags = {
    options: variants.length > 1,
    reviews: hasReviews,
    included: (detail?.includedItems.length ?? 0) > 0 || (detail?.exclusions.length ?? 0) > 0,
    steps: (detail?.steps.length ?? 0) > 0,
    faq: true,
  };
  const chips = sectionChips(sections);
  const sectionRefs = useRef<Partial<Record<SectionKey, HTMLElement | null>>>({});

  // Resolve related entries → full Service objects from the cached catalogue
  // so the rails / list can reuse ServiceCard(Compact). An entry not in the
  // cache is a soft-deleted service (the backend already filters is_active in
  // the WHERE clause; a race with a fresh deletion would show here as a miss)
  // — dropped silently rather than rendering a partial card.
  const hookServices = useMemo(
    () => resolveRelated(related?.hook ?? [], services),
    [related, services],
  );
  const upsellServices = useMemo(
    () => resolveRelated(related?.upsell ?? [], services),
    [related, services],
  );
  const relatedServices = useMemo(
    () => resolveRelated(related?.related ?? [], services),
    [related, services],
  );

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
        className="fixed bottom-0 left-0 right-0 z-50 mx-auto flex h-[85vh] max-w-md flex-col rounded-t-2xl border-t border-border bg-card shadow-xl safe-bottom"
      >
        {/* Drag handle. Visual affordance for the drag-to-dismiss gesture —
            iOS/Android users read this as "I can pull this down". */}
        <div className="flex shrink-0 justify-center pt-3 pb-1">
          <div className="h-1 w-10 rounded-full bg-muted-foreground/30" />
        </div>

        <div className="flex h-12 shrink-0 items-center justify-between px-4">
          <h2 className="truncate text-base font-semibold text-foreground">
            {service?.name ?? "Service"}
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

        {isLoading ? (
          <ServiceSheetSkeleton />
        ) : isError ? (
          <div className="flex flex-1 items-center justify-center px-4">
            <ErrorState message="Couldn't load this service." onRetry={refetch} />
          </div>
        ) : !service ? (
          <div className="flex flex-1 items-center justify-center px-4">
            <p className="text-sm text-muted-foreground">Service not found.</p>
          </div>
        ) : (
          <>
            {/* Scrollable body — leaves room for the sticky CTA below. */}
            <div ref={bodyRef} className="flex-1 overflow-y-auto pb-4">
              {/* SVC-293 / SVC-545 banner slot. Full-bleed, no horizontal
                  padding — the sheet's rounded corners at the top already
                  crop it cleanly. A gallery from the detail's media, else
                  sub-cat art → L1 art → the branded placeholder, never a
                  grey block. Paints from the list cache until the detail
                  lands. */}
              <ServiceBanner service={service} categories={categories} detail={detail} />
              <div className="px-4 pt-4">
                <div className="rounded-xl border border-border bg-card p-4">
                  {/* SVC-533: no name here; the sheet header already shows it. */}
                  {/* SVC-392 / SVC-402: rating pill, or a "New" badge — never
                      "0.0 ⭐". The backend returns a null average and a 0
                      count below 10 reviews (SVC-400), so the frontend keeps
                      no threshold of its own. "This week" stands apart from
                      the rating: a service can be busy before it has 10
                      reviews. Nothing renders until the detail query lands,
                      so a rated service doesn't flash "New" first. */}
                  {detail ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {detail.ratingCount && detail.ratingAverage != null ? (
                        <div className="inline-flex h-6 items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
                          <Star aria-hidden="true" className="size-3.5 fill-current" />
                          <span>{detail.ratingAverage.toFixed(1)}</span>
                          <span aria-hidden="true" className="text-primary/60">
                            ·
                          </span>
                          <span>
                            {detail.ratingCount} {detail.ratingCount === 1 ? "review" : "reviews"}
                          </span>
                        </div>
                      ) : (
                        // h-6 on both: Badge carries a 1px border the pill
                        // doesn't, and the row shouldn't jump between states.
                        <Badge
                          variant="secondary"
                          className="h-6 rounded-full px-2.5 py-1 text-xs font-semibold"
                        >
                          New<span className="sr-only"> service, no ratings yet</span>
                        </Badge>
                      )}
                      {detail.bookingsThisWeek ? (
                        <span className="text-xs font-medium text-muted-foreground">
                          {detail.bookingsThisWeek} this week
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                  {/* SVC-430: markdown, in the subset the admin's preview shows. */}
                  <ServiceDescription
                    text={service.description}
                    className="mt-2 space-y-2 text-sm leading-relaxed text-muted-foreground"
                  />
                  <div className="mt-4 flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                      <Clock className="h-4 w-4" />
                      {selectedVariant?.duration ?? service.duration}
                    </div>
                    {/* SVC-415: always "from" now — even a single variant's
                        price depends on the pro chosen in the marketplace. */}
                    <TilePrice
                      service={service}
                      className="text-right"
                      labelClassName="text-xs font-medium text-muted-foreground"
                      priceClassName="text-xl font-bold text-primary"
                      statusClassName="text-sm font-medium text-muted-foreground"
                    />
                  </div>
                  {/* SVC-484: under the status, right-aligned with it. Empty (and
                      hidden) on a priced service. */}
                  <div className="mt-2 flex justify-end empty:hidden">
                    <NotifyMeButton service={service} />
                  </div>
                </div>
              </div>

              {/* SVC-533: sticky section chips, then the ticket's order —
                  Options, Reviews, trust strip, Included, steps, before/after,
                  FAQ. Each chip-able section mounts under its flag. */}
              {chips.length > 0 && <div className="h-3" aria-hidden />}
              <SectionChips
                sections={chips}
                rootRef={bodyRef}
                sectionRefs={sectionRefs}
                resetKey={serviceId}
              />

              <SectionAnchor id="options" when={sections.options} refs={sectionRefs}>
                <VariantPicker
                  variants={variants}
                  selectedId={selectedVariant?.id}
                  onSelect={setSelectedVariantId}
                  fromPrices={fromPrices}
                />
              </SectionAnchor>

              {/* SVC-548: the real snippet, or no section and no chip. */}
              <SectionAnchor id="reviews" when={sections.reviews} refs={sectionRefs}>
                <ReviewSnippetsSection serviceId={serviceId} />
              </SectionAnchor>

              {/* SVC-387: trust strip supersedes the former KYC/OTP card
                  at this position — one persistent credibility surface
                  rather than two overlapping ones (the KYC + OTP card
                  predated the strip and made its own claims; the strip
                  owns the trust pattern across home, service detail, and
                  tracking now). */}
              <div className="px-4 pt-5">
                <TrustStrip variant="full" />
              </div>

              {/* SVC-392: catalogue-as-mini-magazine. Each section hides
                  itself when its data is empty, so a service without copy
                  renders what it has and nothing more. Scope first (what
                  you'll get + what you won't: SVC-341 keeps exclusions near
                  the top), then process (steps + proof), then FAQ. */}
              <SectionAnchor id="included" when={sections.included} refs={sectionRefs}>
                <IncludedExcludedSection
                  included={detail?.includedItems ?? []}
                  excluded={detail?.exclusions ?? []}
                />
              </SectionAnchor>
              <SectionAnchor id="steps" when={sections.steps} refs={sectionRefs}>
                <RichStepsSection steps={detail?.steps ?? []} />
              </SectionAnchor>
              <BeforeAfterSection pairs={detail?.beforeAfterPhotos ?? []} />
              <SectionAnchor id="faq" when={sections.faq} refs={sectionRefs}>
                <FAQSection faqs={detail?.faqs ?? []} />
              </SectionAnchor>

              {/* SVC-292 related surfaces. Section titles are human — the
                  ticket calls out "Hooks / Upsells / Related" as internal
                  terminology that must not bleed into UI. Empty sections
                  render nothing (no placeholder), per the ticket. */}
              <RelatedRail title="You might also like" services={hookServices} />
              <RelatedRail title="Add these too" services={upsellServices} />
              <RelatedList title="More like this" services={relatedServices} />
            </div>

            {/* Sticky CTA — the sole add-to-cart affordance now. */}
            {showFooter && (
              <div className="shrink-0 border-t border-border bg-card p-4">
                {inCart ? (
                  <div className="flex flex-col gap-2">
                    <div className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-success/10 text-sm font-medium text-success">
                      <Check className="h-4 w-4" /> Added to your cart
                    </div>
                    <button
                      type="button"
                      onClick={handleGoToCart}
                      className="flex h-14 w-full items-center justify-center rounded-xl bg-primary text-base font-semibold text-primary-foreground"
                    >
                      Go to cart →
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleChoosePro}
                    // A service with no priced variant has nothing to rank SPs
                    // for (the backend lists nobody), so there is no pick to make.
                    disabled={!selectedVariant}
                    className="flex h-14 w-full items-center justify-center rounded-xl bg-primary text-base font-semibold text-primary-foreground disabled:opacity-50"
                  >
                    {/* Already in the cart under another variant: picking replaces
                        that line's option and SP, it does not add a second line. */}
                    {inCartAsOtherVariant ? "Choose a pro for this option" : "Choose a pro"}
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </motion.div>
    </>
  );
}

/**
 * SVC-533: a chip's jump target. Mounts its section only when the sheet's
 * flag says it renders (the same flag the chip reads), and registers the
 * element for the chip row's scroll + observer. `scroll-mt-12` keeps the
 * section's top clear of the 48 px sticky row.
 */
function SectionAnchor({
  id,
  when,
  refs,
  children,
}: {
  id: SectionKey;
  when: boolean;
  refs: RefObject<Partial<Record<SectionKey, HTMLElement | null>>>;
  children: ReactNode;
}) {
  if (!when) return null;
  return (
    <div
      ref={(el) => {
        refs.current[id] = el;
      }}
      className="scroll-mt-12"
    >
      {children}
    </div>
  );
}

/**
 * Resolve `{ id }`-shaped related entries against the cached catalogue.
 *
 * The API bucket carries only `{id, name, price, sortOrder}` per entry — enough
 * for the sheet to render a rail without a second request, but not enough to
 * plug into `ServiceCard` (which reads variants for the quick-add pill). Cross-
 * reference against the already-cached `useServices` list to get the full
 * `Service`; an entry not in the cache (soft-deleted between the seed and
 * this fetch) is skipped rather than rendering a partial card.
 *
 * Preserves the API's ordering — the entries are already sorted by
 * `sort_order` on the backend, and the lookup respects that ordering as it
 * walks the input list.
 */
function resolveRelated(
  entries: UI_RelatedServiceEntry[],
  services: Service[] | undefined,
): Service[] {
  if (!services || entries.length === 0) return [];
  const byId = new Map(services.map((s) => [s.id, s]));
  const out: Service[] = [];
  for (const entry of entries) {
    const full = byId.get(entry.id);
    if (full) out.push(full);
  }
  return out;
}

/**
 * Horizontal snap-scroll rail — the shape `CategoryRail` / `PromoCarousel`
 * already use. Kept inline so ServiceSheet is the one file to edit when a
 * fourth related surface lands, and so the "empty section renders nothing"
 * invariant is co-located with the section that would otherwise render it.
 */
function RelatedRail({ title, services }: { title: string; services: Service[] }) {
  // SVC-508: only what's available at the customer's address.
  const { services: shown } = useAvailableServices(services);
  if (shown.length === 0) return null;
  return (
    <section className="pt-5">
      <h4 className="px-4 pb-3 text-base font-semibold text-foreground">{title}</h4>
      <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto pl-4 scrollbar-none">
        {/* SVC-544: each card reads its cover and placeholder icon off the
            cached Service that resolveRelated passed through. */}
        {shown.map((s) => (
          <ServiceCardCompact key={s.id} service={s} />
        ))}
        {/* Trailing gutter so the last card's edge shadow isn't clipped and
            the swipe-past feels intentional — same trick as BookAgainRow. */}
        <div className="w-4 shrink-0" aria-hidden />
      </div>
    </section>
  );
}

/** Vertical list — mirrors the layout `/category/{L2-slug}` renders under
 *  services. Ticket calls for the existing `ServiceCard` here rather than a
 *  bespoke list card, so a service on this list looks identical to a service
 *  on its category page. */
function RelatedList({ title, services }: { title: string; services: Service[] }) {
  // SVC-508: only what's available at the customer's address.
  const { services: shown } = useAvailableServices(services);
  if (shown.length === 0) return null;
  return (
    <section className="pt-5">
      <h4 className="px-4 pb-3 text-base font-semibold text-foreground">{title}</h4>
      <div className="flex flex-col gap-3 px-4">
        {shown.map((s) => (
          <ServiceCard key={s.id} service={s} />
        ))}
      </div>
    </section>
  );
}
