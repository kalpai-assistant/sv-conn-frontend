/**
 * The service sheet's bottom bar per price state (SVC-555). A Coming soon
 * service has no pro to choose, so the bar goes; "No pros online right now" is
 * a different state (pros do cover the address) and keeps it.
 */
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { API_ServiceFromPrice } from "@/hooks/useApi";
import type { Service } from "@/lib/mock-data";

const { state } = vi.hoisted(() => ({
  state: {
    rows: undefined as unknown,
    cart: [] as { serviceId: string; variantId: string }[],
  },
}));

const AC: Service = {
  id: "ac",
  name: "AC servicing",
  categoryId: "c1",
  categoryName: "Appliances",
  description: "Jet wash, gas check.",
  price: 999,
  payout: 700,
  duration: "1 hr",
  variants: [
    { id: "std", label: "Standard", subcategory: null, price: 999, payout: 700 },
    { id: "split", label: "Split 1T", subcategory: null, price: 1199, payout: 840 },
  ],
};

vi.mock("@/hooks/useApi", () => ({
  useServices: () => ({ data: [AC], isLoading: false, isError: false, refetch: vi.fn() }),
  useCategories: () => ({ data: [] }),
  useServiceDetail: () => ({ data: undefined }),
  useFromPrices: () => ({ data: state.rows }),
}));
vi.mock("@/hooks/useTilePoint", () => ({ useTilePoint: () => ({ lat: 12.97, lng: 77.59 }) }));
vi.mock("@/lib/cart-context", () => ({ useCart: () => ({ items: state.cart, add: vi.fn() }) }));
vi.mock("@/lib/pro-selection-context", () => ({
  useProSelection: () => ({ openProSelection: vi.fn() }),
}));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn() }));
vi.mock("@/hooks/useLockBodyScroll", () => ({ useLockBodyScroll: vi.fn() }));
vi.mock("@/lib/back-interceptor", () => ({ pushBackInterceptor: () => () => {} }));
vi.mock("@/components/service/ServiceBanner", () => ({ ServiceBanner: () => null }));
vi.mock("@/components/NotifyMeButton", () => ({ NotifyMeButton: () => null }));
vi.mock("framer-motion", () => ({
  motion: {
    div: ({ children, className }: { children?: ReactNode; className?: string }) => (
      <div className={className}>{children}</div>
    ),
  },
  useMotionValue: () => ({}),
}));

import { ServiceSheet } from "@/components/service/ServiceSheet";

const row = (from: number | null, served: boolean): API_ServiceFromPrice[] => [
  {
    service_id: "ac",
    from_price: from,
    served,
    variants: AC.variants!.map((v) => ({
      variant_id: v.id,
      from_price: from,
      outside_recommended_range: false,
    })),
  },
];
const COMING_SOON = row(null, false);
const THIS_OPTION = [{ serviceId: "ac", variantId: "std" }];
const OTHER_OPTION = [{ serviceId: "ac", variantId: "split" }];

const choose = () => screen.queryByRole("button", { name: /choose a pro/i });
/** The bar itself: the sheet's last child, after the scrolling body. */
const lastInSheet = () => document.querySelector(".safe-bottom")!.lastElementChild!;

beforeEach(() => {
  state.rows = undefined;
  state.cart = [];
  Element.prototype.scrollTo = vi.fn();
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (media: string) => ({
      matches: false,
      media,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }),
  });
});

describe("service sheet footer (SVC-555)", () => {
  // FAILURE CAUGHT: "Choose a pro" on a service nobody offers here, which
  // opens an empty list; or the button gone but its empty bar left.
  it.each([
    ["an empty cart", []],
    ["another option in the cart", OTHER_OPTION],
  ])("a Coming soon service has no bar at all with %s", (_, cart) => {
    state.rows = COMING_SOON;
    state.cart = cart;
    render(<ServiceSheet serviceId="ac" onClose={vi.fn()} />);

    expect(screen.getByText("Coming soon")).toBeInTheDocument();
    expect(choose()).toBeNull();
    expect(lastInSheet().className).toMatch(/overflow-y-auto/);
  });

  // FAILURE CAUGHT: hiding the way to the cart from someone who already has
  // this option in it (say, added before changing the address).
  it("a Coming soon service already in the cart keeps Go to cart", () => {
    state.rows = COMING_SOON;
    state.cart = THIS_OPTION;
    render(<ServiceSheet serviceId="ac" onClose={vi.fn()} />);

    expect(screen.getByRole("button", { name: /go to cart/i })).toBeInTheDocument();
  });

  // FAILURE CAUGHT: hiding on isTileUnbookable (also true for "No pros online
  // right now"), or while the prices load or fail.
  it.each([
    ["priced", row(1200, true)],
    ["no pros online", row(null, true)],
    ["no price data", undefined],
  ])("keeps the button when it is served or unknown: %s", (_, rows) => {
    state.rows = rows;
    const { unmount } = render(<ServiceSheet serviceId="ac" onClose={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Choose a pro" })).toBeEnabled();
    unmount();

    state.cart = OTHER_OPTION;
    render(<ServiceSheet serviceId="ac" onClose={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Choose a pro for this option" })).toBeEnabled();
  });
});
