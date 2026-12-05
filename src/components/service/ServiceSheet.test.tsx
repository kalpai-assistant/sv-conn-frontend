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
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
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
};

// A related-service tap swaps the sheet's `serviceId` on the same mounted
// instance (service-sheet-context renders it without a key).
const RELATED: Service = { ...SERVICE, id: "s2", name: "Single wall painting" };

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
let servicesLoading = false;
let fromPrices: { service_id: string; from_price: number | null; served: boolean }[] | undefined;

vi.mock("@/hooks/useApi", () => ({
  useServices: () => ({
    data: servicesLoading ? undefined : [SERVICE, RELATED],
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
  ServiceCardCompact: ({ service }: { service: Service }) => <div>{service.name}</div>,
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
    expect(screen.getByRole("heading", { name: /recent reviews/i })).toBeInTheDocument();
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

  it("still renders FAQ and Reviews even on an otherwise-empty detail", () => {
    // FAQ falls back to universal copy when the backend sends none, and
    // Reviews ship with illustrative placeholders — both are deliberately
    // persistent surfaces so the sheet never feels incomplete.
    detail = emptyDetail();
    renderSheet();

    expect(screen.getByRole("heading", { name: /frequently asked/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /recent reviews/i })).toBeInTheDocument();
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
