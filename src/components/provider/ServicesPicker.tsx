import { useEffect, useMemo, useRef, useState } from "react";
import { MyServiceRequestsLink } from "@/components/provider/service-requests/MyServiceRequestsLink";
import { formatRupees } from "@/i18n/format";
import { errorText } from "@/i18n/errors";
import { useT } from "@/i18n/LanguageProvider";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronDown,
  Info,
  Loader2,
  Lock,
  Plus,
  Search,
  X,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import { ToneBanner } from "@/components/ToneBanner";
import { ApiError } from "@/lib/api";
import { pushBackInterceptor } from "@/lib/back-interceptor";
import { Skeleton } from "@/components/ui/skeleton";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { VariantPriceRow } from "@/components/provider/VariantPriceRow";
import { LoadingRegion } from "@/components/skeletons/LoadingRegion";
import { TileGridSkeleton } from "@/components/skeletons/TileGridSkeleton";
import { CategoryTile } from "@/components/home/CategoryTile";
import type { Category, Service } from "@/lib/mock-data";
import {
  useCategories,
  useServices,
  useProviderServices,
  useToggleProviderService,
  useMyPricing,
  type API_SpPricingResponse,
} from "@/hooks/useApi";

type PricingGroup = API_SpPricingResponse["services"][number];

interface ServicesPickerProps {
  // When locked (e.g. KYC not yet verified) selection is disabled and a hint
  // is shown instead of letting the provider subscribe (SVC-93 Step 3).
  locked?: boolean;
  title?: string;
  description?: string;
  // SVC-487: a service whose Prices panel to open and scroll to once the lists
  // load (a "variant_added" push tap, via /provider/profile?pricing=). Only
  // for a service the SP offers, and never while locked. `onPricingHandled`
  // runs once it has been dealt with either way, so the caller can drop the
  // param. Onboarding passes neither.
  openPricingFor?: string;
  // The new option's row to scroll to in that panel. The card is the fallback
  // when the row isn't there (switched off since, or unknown).
  openPricingVariant?: string;
  onPricingHandled?: () => void;
  // SVC-438: the "+ Request a new service" link. The profile passes it;
  // onboarding doesn't.
  requestServiceEntry?: boolean;
  // SVC-438: the SP's KYC status. An approved request (SVC-441) can add a
  // service to an SP who isn't verified yet, so a subscribed card says why it
  // gets no bookings. Unset = no note.
  kycStatus?: string;
}

/**
 * "Services I offer" — browse the catalogue by category and tap to subscribe.
 *
 * Replaces the flat toggle list this used to be (SVC-258). That list rendered
 * every active service in one scroll, which the catalogue outgrew: there are
 * 363 of them, so a plumber scrolled past every cleaning, AC and salon service
 * to reach their own. It now mirrors the consumer's browse shape — category
 * grid, then that category's services — because both sides are picking from the
 * same catalogue and the provider's version had no reason to be a spreadsheet.
 *
 * Two deliberate differences from the consumer surface:
 *
 * - **The SP's own prices (SVC-412).** A subscribed card reads "Your price
 *   from ₹X" (its lowest price that is switched on) and opens a "Prices" panel
 *   below it, one row per active variant (`VariantPriceRow`). A card the SP
 *   hasn't taken reads "Platform price from ₹X", the cheapest active variant.
 *   The panel sits below the card's button, never inside it: a text box can't
 *   live inside a <button>. Subscribing opens it, because a new service starts
 *   unpriced and the SP isn't listed for it until it has a price.
 * - **Tap toggles immediately** rather than collecting into a Save button. The
 *   flow is two levels deep, so a batched save invites the trap where backing
 *   out of a category silently discards the selection. The existing per-item
 *   mutation is already optimistic with rollback, so each tap is instant and
 *   self-correcting, and no bulk endpoint is needed.
 *
 * The grid is the seven top-level categories on Home's own tile
 * (`CategoryTile`, SVC-540); sub-categories are groups inside a tile, not
 * tiles beside their parents.
 */
export function ServicesPicker({
  locked = false,
  title,
  description,
  openPricingFor,
  openPricingVariant,
  onPricingHandled,
  requestServiceEntry = false,
  kycStatus,
}: ServicesPickerProps) {
  const { t, lang } = useT("provider");
  const {
    data: services,
    isLoading: servicesLoading,
    isFetching: servicesFetching,
    isError: servicesError,
    refetch: refetchServices,
  } = useServices();
  const {
    data: categories,
    isLoading: catsLoading,
    isError: catsError,
    refetch: refetchCats,
  } = useCategories();
  const {
    data: subscribedIds = [],
    isLoading: subsLoading,
    isFetching: subsFetching,
    isError: subsError,
    refetch: refetchSubs,
  } = useProviderServices();
  const toggle = useToggleProviderService();
  const pricing = useMyPricing();

  // 403 fallback for the unlocked (profile) usage; when `locked` we already block.
  const [kycBlocked, setKycBlocked] = useState(false);
  const [pendingId, setPendingId] = useState<string | null>(null);
  // Null = showing the category grid. Set = drilled into that category.
  const [openCategoryId, setOpenCategoryId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  // Sub-category groups open in that category (SVC-557). Every one starts
  // closed: a group can hold 60 services. Closed again by the actions that hide
  // them (`showCategory`, `search`), never by an effect on the query, which
  // would undo the group a push opens below as it clears a search.
  const [openGroups, setOpenGroups] = useState<ReadonlySet<string>>(() => new Set());
  // Services whose "Prices" panel is open.
  const [pricesOpen, setPricesOpen] = useState<ReadonlySet<string>>(() => new Set());

  const subscribed = useMemo(() => new Set(subscribedIds), [subscribedIds]);

  const pricingByService = useMemo(
    () => new Map((pricing.data?.services ?? []).map((g) => [g.service_id, g])),
    [pricing.data],
  );

  const setOpen = (serviceId: string, open: boolean) =>
    setPricesOpen((prev) => {
      const next = new Set(prev);
      if (open) next.add(serviceId);
      else next.delete(serviceId);
      return next;
    });

  const setGroupOpen = (groupId: string, open: boolean) =>
    setOpenGroups((prev) => {
      const next = new Set(prev);
      if (open) next.add(groupId);
      else next.delete(groupId);
      return next;
    });

  /** Into a category, or back to the grid (null). Its groups start closed. */
  const showCategory = (id: string | null) => {
    setOpenCategoryId(id);
    setOpenGroups(new Set());
  };

  /** Results are one flat list; the groups are closed again after it. */
  const search = (text: string) => {
    setQuery(text);
    if (text.trim()) setOpenGroups(new Set());
  };

  // The category tree (SVC-540). The grid shows only the top level, so every
  // category is placed by walking `parentId` up: `rootOf` is the tile it
  // belongs under, `groupOf` the sub-category directly below that tile, which
  // heads its group inside it (a deeper category groups under that one).
  // `== null`, not `=== null`: a category without the field is top level too.
  const tree = useMemo(() => {
    const byId = new Map((categories ?? []).map((c) => [c.id, c]));
    // The path from a category up to its root, root last. A visited set
    // guards against a cycle in bad data; an unknown id is its own root.
    const path = (id: string) => {
      const out = [id];
      const seen = new Set(out);
      let parent = byId.get(id)?.parentId;
      while (parent != null && !seen.has(parent)) {
        out.push(parent);
        seen.add(parent);
        parent = byId.get(parent)?.parentId;
      }
      return out;
    };
    // Indexed, not `.at(-1)`: Array.prototype.at is iOS 15.4+, the app's
    // floor is 15.0 (the same floor as the no-lookbehind rule).
    const rootOf = (id: string) => {
      const p = path(id);
      return p[p.length - 1];
    };
    const groupOf = (id: string) => {
      const p = path(id);
      return p.length > 1 ? p[p.length - 2] : null;
    };
    const bySortOrder = (a: Category, b: Category) =>
      a.sortOrder - b.sortOrder || a.name.localeCompare(b.name);
    const topLevel = (categories ?? []).filter((c) => c.parentId == null).sort(bySortOrder);
    return { byId, rootOf, groupOf, bySortOrder, topLevel };
  }, [categories]);

  // How many of this provider's subscriptions sit under each tile, its whole
  // subtree included, so a tile can say "2 selected" without drilling in.
  // Built once per data change rather than filtering the 363-service list per
  // tile.
  const selectedPerCategory = useMemo(() => {
    const counts = new Map<string, number>();
    for (const svc of services ?? []) {
      if (!subscribed.has(svc.id)) continue;
      const root = tree.rootOf(svc.categoryId);
      counts.set(root, (counts.get(root) ?? 0) + 1);
    }
    return counts;
  }, [services, subscribed, tree]);

  const trimmedQuery = query.trim().toLowerCase();

  // Search deliberately flattens both levels: someone who knows they fit
  // "geyser" should not have to guess whether it lives under Plumber or
  // Appliances. An empty query falls back to the two-step browse.
  const visibleServices = useMemo(() => {
    const all = services ?? [];
    if (trimmedQuery) {
      return all.filter(
        (s) =>
          s.name.toLowerCase().includes(trimmedQuery) ||
          s.categoryName.toLowerCase().includes(trimmedQuery),
      );
    }
    if (openCategoryId) return all.filter((s) => tree.rootOf(s.categoryId) === openCategoryId);
    return [];
  }, [services, trimmedQuery, openCategoryId, tree]);

  // Inside a tile: the services attached to it directly, with no header, then
  // one group per sub-category in sortOrder. A sub-category with no services
  // gets no group.
  const groups = useMemo(() => {
    if (!openCategoryId || trimmedQuery) return null;
    const direct: Service[] = [];
    const bySub = new Map<string, Service[]>();
    for (const s of visibleServices) {
      const sub = tree.groupOf(s.categoryId);
      if (sub === null) direct.push(s);
      else bySub.set(sub, [...(bySub.get(sub) ?? []), s]);
    }
    const subs = [...bySub.keys()]
      .map((id) => tree.byId.get(id))
      .filter((c): c is Category => c !== undefined)
      .sort(tree.bySortOrder)
      .map((c) => ({ category: c, services: bySub.get(c.id)! }));
    return { direct, subs };
  }, [visibleServices, openCategoryId, trimmedQuery, tree]);

  // A search result's caption: "{sub-category} · {top-level}", or the top
  // level alone for a service attached to it directly.
  const categoryCaption = (service: Service) => {
    const root = tree.rootOf(service.categoryId);
    if (root === service.categoryId) return service.categoryName;
    const top = tree.byId.get(root)?.name;
    return top
      ? t("services.categoryPath", { sub: service.categoryName, top })
      : service.categoryName;
  };

  const openCategory = categories?.find((c) => c.id === openCategoryId);

  const handleToggle = (serviceId: string, subscribe: boolean) => {
    if (locked) return;
    setPendingId(serviceId);
    setOpen(serviceId, subscribe);
    toggle.mutate(
      { serviceId, subscribe },
      {
        onSuccess: () => setKycBlocked(false),
        onError: (err) => {
          if (subscribe) setOpen(serviceId, false);
          if (err instanceof ApiError && err.status === 403) {
            setKycBlocked(true);
          } else {
            toast.error(errorText(err, t("services.toggleFailed"), lang));
          }
        },
        onSettled: () => setPendingId(null),
      },
    );
  };

  // "Your price from ₹X" / "Set your prices" for a subscribed card, "Platform
  // price from ₹X" otherwise. `price` is the cheapest active variant's (0
  // when the catalogue priced none, where "from ₹0" would be wrong). Never
  // `provider_payout`: what the SP receives is shown per row, at its price.
  const cardSubtitle = (serviceId: string, platformFrom: number, isOn: boolean) => {
    if (!isOn) {
      return platformFrom > 0
        ? t("services.platformFrom", { amount: formatRupees(platformFrom, lang) })
        : null;
    }
    if (pricing.isPending) return null;
    const own = (pricingByService.get(serviceId)?.variants ?? []).flatMap((v) =>
      v.is_active === true && v.price_amount !== null ? [v.price_amount] : [],
    );
    return own.length > 0
      ? t("services.yourPriceFrom", { amount: formatRupees(Math.min(...own), lang) })
      : t("services.setPrices");
  };

  // SVC-438: why a subscribed service gets no bookings yet. "submitted" = docs
  // in review; "pending" (no docs) and "rejected" = the SP has to act.
  const unverifiedNote =
    kycStatus === undefined || kycStatus === "verified"
      ? null
      : kycStatus === "submitted"
        ? t("services.unverifiedSubmitted")
        : t("services.unverifiedKyc");

  const loading = servicesLoading || subsLoading || catsLoading;
  const hasError = servicesError || subsError || catsError;
  const showingList = Boolean(trimmedQuery) || Boolean(openCategoryId);
  const showRequestLinks = requestServiceEntry && !locked;

  // SVC-555: back with a category open. A search covers the category, so that
  // goes first: every press changes what is on screen. While the lists load or
  // failed there is no category to see, so the press is left to the page.
  const goBack = (): boolean => {
    if (loading || hasError) return false;
    if (trimmedQuery) setQuery("");
    else showCategory(null);
    return true;
  };
  const goBackRef = useRef(goBack);
  useEffect(() => {
    goBackRef.current = goBack;
  });
  // Registered when a category opens, not on mount: resumed on the services
  // step, this mounts before the wizard registers its own handler and would sit
  // below it. And not again while it stays open, which would lift it above a
  // sheet opened since (last registered wins); the ref hands it the latest state.
  const categoryIsOpen = openCategoryId !== null;
  useEffect(() => {
    if (!categoryIsOpen) return;
    return pushBackInterceptor(() => goBackRef.current());
  }, [categoryIsOpen]);

  // SVC-487 deep-open. Decided once per requested service, after the catalogue
  // and the subscriptions have loaded (`subscribedIds` reads [] until then, so
  // an earlier check would call every service unsubscribed). The ref resets
  // when the caller clears the request, so a second push for the same service
  // opens it again.
  const handledPricingFor = useRef<string | null>(null);
  const [scrollTarget, setScrollTarget] = useState<{
    serviceId: string;
    variantId?: string;
  } | null>(null);
  const serviceRows = useRef(new Map<string, HTMLLIElement>());
  useEffect(() => {
    if (!openPricingFor) {
      handledPricingFor.current = null;
      return;
    }
    if (handledPricingFor.current === openPricingFor || loading) return;
    const service = hasError ? undefined : services?.find((s) => s.id === openPricingFor);
    // SVC-516: a warm cache can predate the service (just approved) or its
    // subscription while a background refetch runs. Wait for that refetch
    // before deciding, or the first "Set your price" tap is lost.
    const found = service !== undefined && subscribed.has(service.id);
    if (!hasError && !found && (servicesFetching || subsFetching)) return;
    handledPricingFor.current = openPricingFor;
    if (service && subscribed.has(service.id) && !locked) {
      setQuery("");
      // The tile it sits under: a sub-category id has no tile of its own. And
      // its group: closed content isn't mounted, so there'd be no card to
      // scroll to.
      setOpenCategoryId(tree.rootOf(service.categoryId));
      const group = tree.groupOf(service.categoryId);
      setOpenGroups(new Set(group === null ? [] : [group]));
      setOpen(service.id, true);
      setScrollTarget({ serviceId: service.id, variantId: openPricingVariant });
    }
    onPricingHandled?.();
    // setOpen and onPricingHandled are new each render; the ref makes this
    // one-shot, so they can't re-run it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    openPricingFor,
    loading,
    hasError,
    services,
    subscribed,
    locked,
    servicesFetching,
    subsFetching,
  ]);

  // Scrolled once the prices have settled, so it lands on the rows rather
  // than a skeleton that then grows (or on the error row with its Retry).
  // The new option's row is centred, never under the bottom nav; without it,
  // the card goes to the top.
  const pricingSettled = !pricing.isPending && !pricing.isFetching;
  useEffect(() => {
    if (!scrollTarget || !pricingSettled) return;
    // A frame later, so the panel has opened. Cleared inside the frame: clearing
    // it here would re-run this effect, whose cleanup cancels the frame.
    const frame = requestAnimationFrame(() => {
      const card = serviceRows.current.get(scrollTarget.serviceId);
      // Matched by value, not a selector: the id comes from a URL.
      const row = [...(card?.querySelectorAll<HTMLElement>("[data-variant-id]") ?? [])].find(
        (el) => el.dataset.variantId === scrollTarget.variantId,
      );
      if (row) row.scrollIntoView({ behavior: "smooth", block: "center" });
      else card?.scrollIntoView({ behavior: "smooth", block: "start" });
      setScrollTarget(null);
    });
    return () => cancelAnimationFrame(frame);
  }, [scrollTarget, pricingSettled]);

  // One service: the subscribe row, its KYC note and its Prices panel.
  const renderRow = (service: Service) => {
    const isOn = subscribed.has(service.id);
    const isPending = pendingId === service.id;
    const subtitle = cardSubtitle(service.id, service.price, isOn);
    return (
      <li
        key={service.id}
        ref={(el) => {
          if (el) serviceRows.current.set(service.id, el);
          else serviceRows.current.delete(service.id);
        }}
      >
        <button
          type="button"
          disabled={locked || isPending}
          aria-pressed={isOn}
          onClick={() => handleToggle(service.id, !isOn)}
          className="flex w-full items-center gap-3 p-4 text-left transition-colors disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
        >
          <span
            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
              isOn ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card"
            }`}
          >
            {isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              isOn && <Check className="h-3.5 w-3.5" />
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-foreground">
              {service.name}
            </span>
            <span className="block truncate text-xs text-muted-foreground">
              {[trimmedQuery ? categoryCaption(service) : null, subtitle]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </span>
        </button>

        {isOn && !locked && unverifiedNote && (
          <p className="flex items-start gap-2 border-t border-border bg-muted px-4 py-2.5 text-xs text-muted-foreground">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
            {unverifiedNote}
          </p>
        )}

        {/* Locked (KYC not verified) shows no rows, in search results too:
            the same card renders both. */}
        {isOn && !locked && (
          <Collapsible
            open={pricesOpen.has(service.id)}
            onOpenChange={(open) => setOpen(service.id, open)}
          >
            <CollapsibleTrigger asChild>
              <button
                type="button"
                className="group flex w-full items-center justify-between border-t border-border px-4 py-2.5 text-xs font-semibold text-primary focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
              >
                {t("services.pricing.toggle")}
                <ChevronDown
                  className="h-4 w-4 transition-transform group-data-[state=open]:rotate-180"
                  aria-hidden
                />
              </button>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <PricingRows
                group={pricingByService.get(service.id)}
                // Until the subscribe settles and the refetch brings the new
                // service in.
                loading={isPending || pricing.isPending || pricing.isFetching}
                failed={pricing.isError}
                onRetry={() => pricing.refetch()}
              />
            </CollapsibleContent>
          </Collapsible>
        )}
      </li>
    );
  };

  return (
    <section className="mt-6">
      {/* The count sits beside the title only (SVC-559): it appears once the
          subscriptions load, and beside the description it re-wrapped that,
          pushing the grid down. */}
      <div className="flex items-start justify-between gap-3">
        <h2 className="min-w-0 text-base font-semibold text-foreground">
          {title ?? t("services.title")}
        </h2>
        {subscribedIds.length > 0 && (
          <span className="shrink-0 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
            {t("services.selected", { count: subscribedIds.length })}
          </span>
        )}
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        {description ?? t("services.description")}
      </p>

      {locked && (
        <ToneBanner tone="warning" icon={Lock} className="mt-4" title={t("services.locked")} />
      )}

      {kycBlocked && !locked && (
        <ToneBanner
          tone="warning"
          icon={AlertTriangle}
          className="mt-4"
          title={t("services.kycBlocked")}
        />
      )}

      {loading && (
        // What loads first is the search field, the request links and the
        // category grid, so that is what this stands in for, at their heights
        // (SVC-559). Field: py-2.5 + a text-sm line = 2.5rem, plus its border.
        <LoadingRegion>
          <Skeleton className="mt-4 h-[calc(2.5rem+2px)] w-full rounded-xl" />
          {showRequestLinks && (
            <div className="flex flex-wrap items-center gap-x-5">
              <LinkPlaceholder label={t("services.requestEntry")} />
              <LinkPlaceholder label={t("services.myRequests")} />
            </div>
          )}
          {/* The seven top-level categories. */}
          <TileGridSkeleton cells={7} className="mt-4" />
        </LoadingRegion>
      )}

      {hasError && !loading && (
        <div className="mt-6 flex flex-col items-center gap-3 py-6 text-center">
          <p className="text-sm text-destructive">{t("services.loadFailed")}</p>
          <button
            type="button"
            onClick={() => {
              if (servicesError) refetchServices();
              if (subsError) refetchSubs();
              if (catsError) refetchCats();
            }}
            className="rounded-lg bg-secondary px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-secondary/80"
          >
            {t("services.tryAgain")}
          </button>
        </div>
      )}

      {!loading && !hasError && (
        <>
          <div className="relative mt-4">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              // `type="text"` with a search inputMode, not `type="search"`:
              // the latter draws the browser's own clear button, which sat
              // next to ours and gave the field two ✕ controls.
              type="text"
              inputMode="search"
              value={query}
              onChange={(e) => search(e.target.value)}
              placeholder={t("services.search")}
              aria-label={t("services.search")}
              className="w-full rounded-xl border border-border bg-card py-2.5 pl-9 pr-9 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-primary"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label={t("services.clear")}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-muted-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {showRequestLinks && (
            <div className="flex flex-wrap items-center gap-x-5">
              <Link
                to="/provider/request-service"
                className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-primary focus-visible:ring-2 focus-visible:ring-primary"
              >
                <Plus className="h-4 w-4" aria-hidden />
                {t("services.requestEntry")}
              </Link>
              {/* SVC-439: the tracker, with the unseen count. */}
              <MyServiceRequestsLink />
            </div>
          )}

          {/* Category grid — only when not searching and not drilled in. */}
          {!showingList && (
            // Top-level categories only, on Home's tile (SVC-540). The badge
            // counts the whole subtree's subscriptions.
            <div className="mt-4 grid grid-cols-3 items-start gap-3">
              {tree.topLevel.map((cat) => {
                const count = selectedPerCategory.get(cat.id) ?? 0;
                return (
                  <CategoryTile
                    key={cat.id}
                    name={cat.name}
                    slug={cat.slug}
                    iconKey={cat.iconKey}
                    media={cat.media}
                    onClick={() => showCategory(cat.id)}
                    badge={
                      count > 0 ? (
                        <>
                          <span
                            aria-hidden="true"
                            className="absolute right-1.5 top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-xs font-semibold text-primary-foreground"
                          >
                            {count}
                          </span>
                          {/* SVC-555: the tile's name ends "…, 1 selected". */}
                          <span className="sr-only">
                            {`, ${t("services.selected", { count })}`}
                          </span>
                        </>
                      ) : undefined
                    }
                  />
                );
              })}
            </div>
          )}

          {/* Service list — a drilled-into category, or search results. */}
          {showingList && (
            <>
              {openCategoryId && !trimmedQuery && (
                <button
                  type="button"
                  onClick={() => showCategory(null)}
                  className="mt-4 flex items-center gap-1 text-sm font-semibold text-primary"
                >
                  <ArrowLeft className="h-4 w-4" /> {t("services.allCategories")}
                </button>
              )}

              {openCategory && !trimmedQuery && (
                // Title step, the same as its group headers: a sub-heading is
                // never bigger than its parent.
                <h3 className="mt-3 text-base font-semibold text-foreground">
                  {openCategory.name}
                </h3>
              )}

              {/* Services attached to the tile itself (no header), or the
                  search results, or the empty row. */}
              {(!groups || groups.direct.length > 0 || groups.subs.length === 0) && (
                <ul className="mt-3 divide-y divide-border overflow-hidden rounded-xl border border-border">
                  {(groups ? groups.direct : visibleServices).map(renderRow)}

                  {visibleServices.length === 0 && (
                    <li className="p-4 text-sm text-muted-foreground">
                      {trimmedQuery
                        ? t("services.noMatch", { query: query.trim() })
                        : t("services.noActive")}
                    </li>
                  )}
                </ul>
              )}

              {/* Then one group per sub-category, closed until tapped. Its
                  header says how many of the provider's services are inside. */}
              {groups?.subs.map(({ category, services: rows }) => {
                const picked = rows.filter((s) => subscribed.has(s.id)).length;
                return (
                  <Collapsible
                    key={category.id}
                    open={openGroups.has(category.id)}
                    onOpenChange={(open) => setGroupOpen(category.id, open)}
                    className="mt-3"
                  >
                    <h4 className="text-base font-semibold text-foreground">
                      <CollapsibleTrigger asChild>
                        <button
                          type="button"
                          className="group flex min-h-11 w-full items-center justify-between gap-3 text-left focus-visible:ring-2 focus-visible:ring-primary"
                        >
                          <span className="min-w-0">
                            <span className="block">{category.name}</span>
                            <span className="sr-only">, </span>
                            <span className="block text-xs font-normal text-muted-foreground">
                              {t("services.groupCount", { count: rows.length })}
                              {picked > 0 && ` · ${t("services.selected", { count: picked })}`}
                            </span>
                          </span>
                          <ChevronDown
                            className="h-4 w-4 shrink-0 transition-transform group-data-[state=open]:rotate-180"
                            aria-hidden
                          />
                        </button>
                      </CollapsibleTrigger>
                    </h4>
                    <CollapsibleContent>
                      <ul className="mt-2 divide-y divide-border overflow-hidden rounded-xl border border-border">
                        {rows.map(renderRow)}
                      </ul>
                    </CollapsibleContent>
                  </Collapsible>
                );
              })}
            </>
          )}
        </>
      )}
    </section>
  );
}

/**
 * Holds the place of a "+ Request a new service"-style link while the lists
 * load (SVC-559). It is as wide as the real label, so the pair wraps onto two
 * lines exactly when the links do, in every language. The label is drawn by
 * CSS, unseen: never in the DOM text, so nothing can read it or find it as the
 * link.
 */
function LinkPlaceholder({ label }: { label: string }) {
  return (
    <Skeleton
      aria-hidden="true"
      data-testid="link-placeholder"
      data-label={label}
      className="mt-3 inline-flex pl-[1.375rem] text-sm font-semibold before:invisible before:content-[attr(data-label)]"
    />
  );
}

/** The "Prices" panel of one subscribed service. */
function PricingRows({
  group,
  loading,
  failed,
  onRetry,
}: {
  group: PricingGroup | undefined;
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
}) {
  const { t } = useT("provider");
  if (failed && !group) {
    return (
      <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-3">
        <p className="text-xs text-destructive">{t("services.pricing.loadFailed")}</p>
        <button
          type="button"
          onClick={onRetry}
          className="shrink-0 rounded-lg bg-secondary px-3 py-1.5 text-xs font-medium text-foreground"
        >
          {t("services.tryAgain")}
        </button>
      </div>
    );
  }
  if (!group && loading) {
    // Just subscribed: the pricing query is refetching to bring it in.
    return (
      <LoadingRegion>
        <div className="space-y-2 border-t border-border p-4">
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-9 w-full" />
        </div>
      </LoadingRegion>
    );
  }
  if (!group || group.variants.length === 0) {
    return (
      <p className="border-t border-border px-4 py-3 text-xs text-muted-foreground">
        {t("services.pricing.noVariants")}
      </p>
    );
  }
  return (
    <ul className="divide-y divide-border border-t border-border bg-muted/30">
      {group.variants.map((variant) => (
        <VariantPriceRow key={variant.variant_id} variant={variant} />
      ))}
    </ul>
  );
}
