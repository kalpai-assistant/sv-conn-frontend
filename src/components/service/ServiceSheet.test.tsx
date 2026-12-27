/**
 * The service sheet's catalogue surface (SVC-341 → SVC-392).
 *
 * SVC-341 shipped the first scope sections (collapsible steps + an amber
 * "Not included" card). SVC-392 overhauls the surface: steps become
 * horizontal-scroll cards, "Not included" moves inside a two-column
 * "What's covered" grid alongside "What's included", and new sections
 * (Before/After, FAQ, Reviews) stack below.
 *
 * These tests pin ONLY what the sheet itself owns — section ordering,
 * section-level empty-state hiding, and the title-card rating pill. The
 * visual contract of each section (step-card shape, FAQ accordion, etc.)
 * lives in the individual section files' own tests. Pinning both would
 * couple two files to the same decisions.
 *
 * `useServiceDetail` is mocked with the shape it guarantees (always
 * arrays; its own tests cover null / [] / missing).
 */
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { Service } from "@/lib/mock-data";
import type { UI_ServiceDetail } from "@/hooks/useApi";

const SERVICE: Service = {
  id: "s1",
  name: "Full room painting",
  categoryId: "c1",
  categoryName: "Painting",
  description: "Two coats of emulsion on all four walls.",
  price: 4999,
  payout: 4000,
  duration: "6 hrs",
  variants: [],
  // SVC-548: the Reviews section (and its chip) render only with a real
  // snippet from the list. Most tests here pin the full sheet, so the default
  // service has one; the no-snippet cases clear it.
  reviewSnippet: {
    text: "Even coats, no drips.",
    reviewerFirstName: "Kavya",
    createdAt: "2026-12-01T10:00:00Z",
  },
};
const NO_SNIPPET: Service = { ...SERVICE, reviewSnippet: null };

// A related-service tap swaps the sheet's `serviceId` on the same mounted
// instance (service-sheet-context renders it without a key).
// SVC-544: with a cover, as mapService resolves it from the cached catalogue.
const RELATED: Service = {
  ...SERVICE,
  id: "s2",
  name: "Single wall painting",
  cover: { src: "https://cdn.test/wall.webp", alt: null, art: false },
};

const STEPS = [
  { title: "Inspect walls" },
  { title: "Cover furniture" },
  { title: "Sand + prime" },
  { title: "Two coats" },
  { title: "Clean up" },
];
const INCLUDED = ["Two coats of emulsion", "Furniture masking + protection", "Site clean-up"];
const EXCLUSIONS = ["Ceiling painting", "Moving heavy furniture", "Crack repair"];
const FAQS = [
  { question: "Do I supply paint?", answer: "No — tell us the shade in the booking notes." },
];

const emptyDetail = (): UI_ServiceDetail => ({
  related: { hook: [], upsell: [], related: [] },
  steps: [],
  exclusions: [],
  includedItems: [],
  heroImageUrl: null,
  faqs: [],
  beforeAfterPhotos: [],
  ratingAverage: null,
  ratingCount: null,
  bookingsThisWeek: null,
});

const withDetail = (partial: Partial<UI_ServiceDetail>): UI_ServiceDetail => ({
  ...emptyDetail(),
  ...partial,
});

let detail: UI_ServiceDetail | undefined;
// SVC-533: the chip tests need a service with options; the rest use SERVICE.
let currentService: Service = SERVICE;
let servicesLoading = false;
let fromPrices: { service_id: string; from_price: number | null; served: boolean }[] | undefined;

vi.mock("@/hooks/useApi", () => ({
  useServices: () => ({
    data: servicesLoading ? undefined : [currentService, RELATED],
    isLoading: servicesLoading,
    isError: false,
    refetch: vi.fn(),
  }),
  useCategories: () => ({ data: [] }),
  useServiceDetail: () => ({ data: detail }),
  useFromPrices: () => ({ data: fromPrices }),
}));
// SVC-415: the header label is TilePrice. A fixed point so it reads `fromPrices`.
vi.mock("@/hooks/useTilePoint", () => ({ useTilePoint: () => ({ lat: 12.97, lng: 77.59 }) }));
vi.mock("@/lib/cart-context", () => ({
  useCart: () => ({ items: [], add: vi.fn() }),
}));
// SVC-416: the CTA opens the pro sheet. Its behaviour is pinned in
// ServiceSheet.proSelection.test.tsx, with the real providers.
vi.mock("@/lib/pro-selection-context", () => ({
  useProSelection: () => ({ openProSelection: vi.fn() }),
}));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn() }));
vi.mock("@/hooks/useLockBodyScroll", () => ({ useLockBodyScroll: vi.fn() }));
vi.mock("@/lib/back-interceptor", () => ({ pushBackInterceptor: () => () => {} }));
vi.mock("@/components/service/ServiceBanner", () => ({ ServiceBanner: () => null }));
// The related lists' cards open other sheets (their own context); only which
// services a list shows matters here.
vi.mock("@/components/ServiceCard", () => ({
  ServiceCard: ({ service }: { service: Service }) => <div>{service.name}</div>,
}));
vi.mock("@/components/home/ServiceCardCompact", () => ({
  ServiceCardCompact: ({ service }: { service: Service }) => (
    <div data-rail-card={service.id} data-cover={service.cover?.src ?? ""}>
      {service.name}
    </div>
  ),
}));
vi.mock("framer-motion", () => ({
  motion: {
    // Strip the gesture/animation props so they don't land on a DOM node.
    div: ({
      children,
      className,
      onClick,
    }: {
      children?: ReactNode;
      className?: string;
      onClick?: () => void;
    }) => (
      <div className={className} onClick={onClick}>
        {children}
      </div>
    ),
  },
  useMotionValue: () => ({}),
}));

import { ServiceSheet } from "@/components/service/ServiceSheet";

const renderSheet = () => render(<ServiceSheet serviceId="s1" onClose={vi.fn()} />);

beforeEach(() => {
  detail = undefined;
  currentService = SERVICE;
  servicesLoading = false;
  fromPrices = undefined;
  // The sheet resets its scroll on every service swap; jsdom has no layout.
  Element.prototype.scrollTo = vi.fn();
  // jsdom doesn't ship matchMedia (TrustStrip subscribes to it).
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
});

describe("section-level empty-state hiding", () => {
  it("renders every section when the detail response is populated", () => {
    detail = withDetail({
      steps: STEPS,
      exclusions: EXCLUSIONS,
      includedItems: INCLUDED,
      faqs: FAQS,
    });
    renderSheet();

    expect(screen.getByRole("heading", { name: /what's covered/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /here's what we'll do/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /frequently asked/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /^reviews$/i })).toBeInTheDocument();
    for (const item of INCLUDED) expect(screen.getByText(item)).toBeInTheDocument();
    for (const item of EXCLUSIONS) expect(screen.getByText(item)).toBeInTheDocument();
  });

  it("hides What's covered when both included and excluded lists are empty", () => {
    detail = withDetail({ steps: STEPS });
    renderSheet();

    expect(screen.queryByRole("heading", { name: /what's covered/i })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /here's what we'll do/i })).toBeInTheDocument();
  });

  it("hides Steps when no steps are supplied", () => {
    detail = withDetail({ exclusions: EXCLUSIONS });
    renderSheet();

    expect(
      screen.queryByRole("heading", { name: /here's what we'll do/i }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /what's covered/i })).toBeInTheDocument();
  });

  it("hides Before/After when no pairs are supplied", () => {
    detail = withDetail({ steps: STEPS });
    renderSheet();

    expect(screen.queryByRole("heading", { name: /before.*after/i })).not.toBeInTheDocument();
  });

  it("still renders FAQ (and Reviews, given a snippet) on an otherwise-empty detail", () => {
    // FAQ falls back to universal copy when the backend sends none. Reviews
    // depend on the list's snippet only, not on the detail (SVC-548).
    detail = emptyDetail();
    renderSheet();

    expect(screen.getByRole("heading", { name: /frequently asked/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /^reviews$/i })).toBeInTheDocument();
  });

  // FAILURE CAUGHT (SVC-548): an empty Reviews heading on every service below
  // the backend's 10-review gate — all of beta today.
  it("no snippet: no Reviews section at all, FAQ still renders", () => {
    currentService = NO_SNIPPET;
    detail = withDetail({ ratingAverage: 4.9, ratingCount: 120 });
    renderSheet();

    expect(screen.getByRole("heading", { name: /frequently asked/i })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /^reviews$/i })).not.toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/illustrative|recent reviews/i);
  });

  // SVC-415: the header uses the shared tile label, always with "from".
  it("shows the tile label in the header: catalogue fallback, then the point's state", () => {
    fromPrices = undefined;
    const { unmount } = renderSheet();
    expect(document.querySelector("[data-tile-price]")?.textContent).toBe("from ₹4,999");
    unmount();

    fromPrices = [{ service_id: SERVICE.id, from_price: null, served: false }];
    renderSheet();
    expect(screen.getByText("Coming soon")).toBeInTheDocument();
    fromPrices = undefined;
  });

  // FAILURE CAUGHT (SVC-508): the sheet's related lists still advertising a
  // service no SP covers at the address (Vipul: browse shows only what's
  // available), or hiding it before the availability data is in.
  it("leaves a coming-soon service out of the related lists, but only with data", () => {
    const entry = { id: RELATED.id, name: RELATED.name, price: RELATED.price, sortOrder: 1 };
    detail = withDetail({ related: { hook: [entry], upsell: [], related: [entry] } });

    fromPrices = undefined;
    const { unmount } = renderSheet();
    expect(screen.getByRole("heading", { name: "You might also like" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "More like this" })).toBeInTheDocument();
    unmount();

    fromPrices = [
      { service_id: SERVICE.id, from_price: 4500, served: true },
      { service_id: RELATED.id, from_price: null, served: false },
    ];
    renderSheet();
    expect(screen.queryByRole("heading", { name: "You might also like" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "More like this" })).toBeNull();
    fromPrices = undefined;
  });

  // FAILURE CAUGHT (SVC-544): a related rail building its card from the bare
  // `{id, name, price}` entry instead of the cached Service, so the card has
  // no cover and every rail tile shows the placeholder despite a photo.
  it("related-rail cards get the cached service, cover included", () => {
    const entry = { id: RELATED.id, name: RELATED.name, price: RELATED.price, sortOrder: 1 };
    detail = withDetail({ related: { hook: [entry], upsell: [], related: [] } });
    const { container } = renderSheet();
    const card = container.querySelector('[data-rail-card="s2"]')!;
    expect(card).toHaveAttribute("data-cover", "https://cdn.test/wall.webp");
  });

  it("renders the base sheet (title + description + price) when the detail query hasn't landed yet", () => {
    detail = undefined;
    renderSheet();

    expect(screen.getByText(SERVICE.description)).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /what's covered/i })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: /here's what we'll do/i }),
    ).not.toBeInTheDocument();
  });
});

// SVC-402: below 10 reviews the backend sends a null average and a 0 count
// (SVC-400), and the sheet shows "New" — it holds no threshold of its own.
describe("title-card rating pill", () => {
  // The pill lives inside the service's description card, so we scope
  // queries to that card to avoid false positives from the Reviews section
  // (which carries its own illustrative star ratings).
  const descriptionCard = () => screen.getByText(SERVICE.description).closest("div")!;

  it("renders the rating + review count + this week when rated", () => {
    detail = withDetail({ ratingAverage: 4.7, ratingCount: 86, bookingsThisWeek: 12 });
    renderSheet();

    expect(screen.getByText("4.7")).toBeInTheDocument();
    expect(screen.getByText("86 reviews")).toBeInTheDocument();
    expect(screen.getByText("12 this week")).toBeInTheDocument();
    expect(screen.queryByText("New")).not.toBeInTheDocument();
  });

  it("says '1 review', singular", () => {
    detail = withDetail({ ratingAverage: 5, ratingCount: 1 });
    renderSheet();

    expect(screen.getByText("1 review")).toBeInTheDocument();
  });

  it("shows 'New' when the rating is null — never '0.0 ⭐'", () => {
    detail = withDetail({ ratingAverage: null, ratingCount: null });
    renderSheet();

    expect(screen.getByText("New")).toBeInTheDocument();
    expect(screen.getByText(/no ratings yet/)).toHaveClass("sr-only");
    expect(descriptionCard().querySelector('[class*="bg-primary/10"]')).toBeNull();
    expect(descriptionCard().textContent).not.toMatch(/0\.0|reviews?\b/);
  });

  it("shows 'New' when the backend sends a 0 count with a null average", () => {
    detail = withDetail({ ratingAverage: null, ratingCount: 0 });
    renderSheet();

    expect(screen.getByText("New")).toBeInTheDocument();
    expect(descriptionCard().textContent).not.toMatch(/0\.0/);
  });

  it("shows 'this week' next to 'New' when there's no rating yet", () => {
    detail = withDetail({ ratingAverage: null, ratingCount: 0, bookingsThisWeek: 3 });
    renderSheet();

    expect(screen.getByText("New")).toBeInTheDocument();
    expect(screen.getByText("3 this week")).toBeInTheDocument();
  });

  it("omits 'this week' when bookingsThisWeek is null or 0 but keeps the rating", () => {
    detail = withDetail({ ratingAverage: 4.6, ratingCount: 40, bookingsThisWeek: null });
    const { unmount } = renderSheet();

    expect(screen.getByText("4.6")).toBeInTheDocument();
    expect(screen.getByText("40 reviews")).toBeInTheDocument();
    expect(screen.queryByText(/this week/)).not.toBeInTheDocument();
    unmount();

    detail = withDetail({ ratingAverage: 4.6, ratingCount: 40, bookingsThisWeek: 0 });
    renderSheet();
    expect(screen.queryByText(/this week/)).not.toBeInTheDocument();
  });

  it("renders neither 'New' nor a rating before the detail query lands", () => {
    detail = undefined;
    renderSheet();

    expect(screen.queryByText("New")).not.toBeInTheDocument();
    expect(descriptionCard().textContent).not.toMatch(/\d+ reviews?/);
  });
});

// SVC-397: the body's spinner became the summary card's shape, announced.
describe("while the service loads", () => {
  it("shows an announced skeleton under the real header", () => {
    servicesLoading = true;
    renderSheet();

    const region = screen.getByRole("status");
    expect(region).toHaveAttribute("aria-busy", "true");
    expect(region).toHaveTextContent("Loading…");
    expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /choose a pro/i })).not.toBeInTheDocument();
  });
});

// ---------------------------------------------------------------------------
// SVC-533: one name, section chips, the new order.
// ---------------------------------------------------------------------------

const OPTIONS: Service["variants"] = [
  { id: "v1", label: "1 room", subcategory: null, price: 4999, payout: 4000 },
  { id: "v2", label: "2 rooms", subcategory: null, price: 8999, payout: 7000 },
];
const RICH = () =>
  withDetail({ steps: STEPS, exclusions: EXCLUSIONS, includedItems: INCLUDED, faqs: FAQS });

const chipNav = () => screen.queryByRole("navigation", { name: "Sections" });
const chips = () => within(chipNav()!).getAllByRole("button");
const chipNames = () => chips().map((b) => b.textContent);
const chip = (name: string) => within(chipNav()!).getByRole("button", { name });
const activeChips = () =>
  chips()
    .filter((b) => b.getAttribute("aria-current") === "true")
    .map((b) => b.textContent);

// What each chip must land on, by the section's own heading.
const TARGET: Record<string, (el: HTMLElement) => HTMLElement> = {
  Options: (el) => within(el).getByRole("group", { name: /choose an option/i }),
  Reviews: (el) => within(el).getByRole("heading", { name: /^reviews$/i }),
  Included: (el) => within(el).getByRole("heading", { name: /what's covered/i }),
  "How it works": (el) => within(el).getByRole("heading", { name: /here's what we'll do/i }),
  FAQ: (el) => within(el).getByRole("heading", { name: /frequently asked/i }),
};

type FakeObserver = {
  cb: (entries: Partial<IntersectionObserverEntry>[]) => void;
  options?: IntersectionObserverInit;
  targets: Element[];
};
let observers: FakeObserver[] = [];
const lastObserver = () => observers[observers.length - 1];
/** The observed section that holds `heading`. */
const observedSection = (heading: RegExp) =>
  lastObserver().targets.find((t) =>
    within(t as HTMLElement).queryByRole("heading", { name: heading }),
  )!;
const intersect = (heading: RegExp) =>
  act(() => lastObserver().cb([{ target: observedSection(heading), isIntersecting: true }]));

let scrollIntoView: ReturnType<typeof vi.fn>;

beforeEach(() => {
  observers = [];
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      rec: FakeObserver;
      constructor(cb: FakeObserver["cb"], options?: IntersectionObserverInit) {
        this.rec = { cb, options, targets: [] };
        observers.push(this.rec);
      }
      observe(el: Element) {
        this.rec.targets.push(el);
      }
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    },
  );
  scrollIntoView = vi.fn();
  Element.prototype.scrollIntoView = scrollIntoView as unknown as Element["scrollIntoView"];
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("SVC-533 one name", () => {
  // FAILURE CAUGHT: the name under the banner coming back (the header
  // already shows it), or the header losing it instead of the body copy.
  it("shows the service name once, as the sheet header", () => {
    detail = RICH();
    renderSheet();
    expect(screen.getAllByText(SERVICE.name)).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 2, name: SERVICE.name })).toBeInTheDocument();
  });
});

describe("SVC-533 section chips", () => {
  // FAILURE CAUGHT: a chip for a section that rendered nothing, a section
  // with no chip, or a chip wired to its neighbour's section — the chips and
  // the sections drifting apart instead of reading one set of flags.
  it("rich detail with options: five chips in body order, each landing on its own section", () => {
    currentService = { ...SERVICE, variants: OPTIONS };
    detail = RICH();
    renderSheet();

    expect(chipNames()).toEqual(["Options", "Reviews", "Included", "How it works", "FAQ"]);
    for (const name of chipNames()) {
      scrollIntoView.mockClear();
      fireEvent.click(chip(name!));
      expect(scrollIntoView).toHaveBeenCalledTimes(1);
      const target = scrollIntoView.mock.contexts[0] as HTMLElement;
      expect(TARGET[name!](target)).toBeInTheDocument();
      expect(scrollIntoView).toHaveBeenCalledWith({ behavior: "smooth", block: "start" });
    }
  });

  it("bare detail, one option: only the sections that always render (Reviews, FAQ)", () => {
    detail = emptyDetail();
    renderSheet();
    expect(chipNames()).toEqual(["Reviews", "FAQ"]);
  });

  it("before the detail lands: no Included / How it works chip", () => {
    currentService = { ...SERVICE, variants: OPTIONS };
    detail = undefined;
    renderSheet();
    expect(chipNames()).toEqual(["Options", "Reviews", "FAQ"]);
  });

  // FAILURE CAUGHT (SVC-548): a Reviews chip that scrolls to nothing because
  // the chip kept the old always-true flag while the section went away.
  it("no snippet: no Reviews chip, the rest unchanged", () => {
    currentService = { ...NO_SNIPPET, variants: OPTIONS };
    detail = RICH();
    renderSheet();
    expect(chipNames()).toEqual(["Options", "Included", "How it works", "FAQ"]);
  });

  it("no snippet on a bare sheet: FAQ alone, so no chip row", () => {
    currentService = NO_SNIPPET;
    detail = emptyDetail();
    renderSheet();
    expect(chipNav()).toBeNull();
  });

  // FAILURE CAUGHT: the jump animating for a user who asked for reduced motion.
  it("jumps without smooth scrolling under reduced motion", () => {
    vi.mocked(window.matchMedia).mockImplementation(
      (query: string) =>
        ({
          matches: query.includes("prefers-reduced-motion"),
          media: query,
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          addListener: vi.fn(),
          removeListener: vi.fn(),
        }) as unknown as MediaQueryList,
    );
    detail = RICH();
    renderSheet();
    fireEvent.click(chip("FAQ"));
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: "auto", block: "start" });
  });

  // FAILURE CAUGHT: observing the viewport instead of the sheet body (the
  // body is the scroller, so the highlight would never move), or the
  // highlight not following the section in view.
  it("highlights the first chip at the top, then the section the body scrolls to", () => {
    currentService = { ...SERVICE, variants: OPTIONS };
    detail = RICH();
    renderSheet();

    expect(activeChips()).toEqual(["Options"]);
    const root = lastObserver().options?.root as HTMLElement;
    expect(root).toBeInstanceOf(HTMLElement);
    expect(root.className).toContain("overflow-y-auto");
    expect(root).toContainElement(chipNav());

    intersect(/what's covered/i);
    expect(activeChips()).toEqual(["Included"]);
  });

  // FAILURE CAUGHT: FAQ never highlighting on a short sheet, where it can't
  // scroll up to the band under the chips.
  it("highlights the last chip when the body is scrolled to the bottom", () => {
    detail = RICH();
    renderSheet();
    const root = lastObserver().options?.root as HTMLElement;
    Object.defineProperty(root, "scrollHeight", { configurable: true, value: 2000 });
    Object.defineProperty(root, "clientHeight", { configurable: true, value: 600 });
    Object.defineProperty(root, "scrollTop", { configurable: true, value: 1400 });
    fireEvent.scroll(root);
    expect(activeChips()).toEqual(["FAQ"]);
  });

  // FAILURE CAUGHT: on a short sheet, tapping "How it works" scrolls to the
  // bottom and the bottom rule steals the highlight for FAQ.
  it("keeps a tapped chip at the bottom while its section is on screen", () => {
    detail = RICH();
    renderSheet();
    const root = lastObserver().options?.root as HTMLElement;
    fireEvent.click(chip("How it works"));

    const rect = (top: number, bottom: number) => ({ top, bottom }) as DOMRect;
    root.getBoundingClientRect = () => rect(0, 600);
    observedSection(/here's what we'll do/i).getBoundingClientRect = () => rect(200, 420);
    Object.defineProperty(root, "scrollHeight", { configurable: true, value: 2000 });
    Object.defineProperty(root, "clientHeight", { configurable: true, value: 600 });
    Object.defineProperty(root, "scrollTop", { configurable: true, value: 1400 });
    fireEvent(root, new Event("scrollend"));
    expect(activeChips()).toEqual(["How it works"]);

    // Scrolled away and back without a tap: the bottom goes to the last chip.
    observedSection(/here's what we'll do/i).getBoundingClientRect = () => rect(-900, -700);
    fireEvent.scroll(root);
    expect(activeChips()).toEqual(["FAQ"]);
  });

  // FAILURE CAUGHT: the highlight moving to a chip past the right edge of a
  // 360 px row (five chips are ~470 px wide), so nothing looks active.
  it("scrolls the chip row sideways to show the active chip", () => {
    currentService = { ...SERVICE, variants: OPTIONS };
    detail = RICH();
    renderSheet();
    const nav = chipNav()!;
    const navScroll = vi.fn();
    nav.scrollTo = navScroll as unknown as Element["scrollTo"];
    Object.defineProperty(nav, "clientWidth", { configurable: true, value: 360 });
    const faq = chip("FAQ");
    Object.defineProperty(faq, "offsetLeft", { configurable: true, value: 420 });
    Object.defineProperty(faq, "offsetWidth", { configurable: true, value: 60 });

    intersect(/frequently asked/i);
    expect(activeChips()).toEqual(["FAQ"]);
    expect(navScroll).toHaveBeenCalledWith({ left: 270, behavior: "smooth" });
  });

  // FAILURE CAUGHT: the highlight flickering through every section the
  // smooth scroll passes after a tap, or staying stuck after it ends.
  it("keeps the tapped chip while its scroll runs, then follows the body again", () => {
    detail = RICH();
    renderSheet();

    fireEvent.click(chip("FAQ"));
    expect(activeChips()).toEqual(["FAQ"]);
    intersect(/what's covered/i);
    expect(activeChips()).toEqual(["FAQ"]);

    fireEvent(lastObserver().options?.root as HTMLElement, new Event("scrollend"));
    expect(activeChips()).toEqual(["Included"]);
  });

  it("releases the tap lock after 800 ms when scrollend never comes", () => {
    vi.useFakeTimers();
    detail = RICH();
    renderSheet();

    fireEvent.click(chip("FAQ"));
    intersect(/what's covered/i);
    expect(activeChips()).toEqual(["FAQ"]);
    act(() => {
      vi.advanceTimersByTime(800);
    });
    expect(activeChips()).toEqual(["Included"]);
  });

  // FAILURE CAUGHT: a tap lock surviving a related-service swap, so the new
  // service's highlight is frozen until a stale timer fires.
  it("a service swap clears the tap lock: the observer works at once on the new service", () => {
    detail = RICH();
    const { rerender } = renderSheet();
    fireEvent.click(chip("FAQ"));

    rerender(<ServiceSheet serviceId={RELATED.id} onClose={vi.fn()} />);
    expect(activeChips()).toEqual(["Reviews"]);
    intersect(/what's covered/i);
    expect(activeChips()).toEqual(["Included"]);
  });
});

describe("SVC-533 body order", () => {
  // FAILURE CAUGHT: Reviews sliding back under FAQ (the ticket's acceptance
  // line), or Options / the trust strip leaving their slots.
  it("options → reviews → trust strip → covered → steps → FAQ", () => {
    currentService = { ...SERVICE, variants: OPTIONS };
    detail = RICH();
    renderSheet();

    const order = [
      chipNav()!,
      screen.getByRole("group", { name: /choose an option/i }),
      screen.getByRole("heading", { name: /^reviews$/i }),
      screen.getByLabelText("Service guarantees"),
      screen.getByRole("heading", { name: /what's covered/i }),
      screen.getByRole("heading", { name: /here's what we'll do/i }),
      screen.getByRole("heading", { name: /frequently asked/i }),
    ];
    for (let i = 0; i < order.length - 1; i++) {
      expect(
        order[i].compareDocumentPosition(order[i + 1]) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    }
  });
});
