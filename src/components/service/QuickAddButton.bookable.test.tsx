/**
 * SVC-536 V7: ADD and "Notify me" never show together.
 *
 * Runs the real QuickAddButton over the real useTileState and its
 * isTileUnbookable helper (the one NotifyMeButton uses), with only the point
 * and the from-prices row mocked: the same inputs the tile label reads.
 *
 * FAILURE CAUGHT:
 * - ADD comes back on a "No pros online" / "Coming soon" tile, beside
 *   Notify me, offering a booking nobody can take;
 * - the stepper disappears with it once the service is already in the cart,
 *   so the customer can no longer remove the line from the tile;
 * - ADD flickers out while from-prices loads (no row yet).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const h = vi.hoisted(() => ({
  point: { lat: 18.53, lng: 73.84 } as { lat: number; lng: number } | null,
  rows: [] as Array<{ service_id: string; from_price: number | null; served: boolean }>,
  items: [] as Array<{ serviceId: string; quantity: number }>,
}));

vi.mock("@/hooks/useTilePoint", () => ({ useTilePoint: () => h.point }));
vi.mock("@/hooks/useApi", () => ({
  useFromPrices: () => ({ data: h.point ? h.rows : undefined }),
}));
// Read by useTileComingSoonTap before SVC-536 dropped it from ADD; kept so the
// test fails on the old code for the real reason, not a missing mock.
vi.mock("@/hooks/useSelectedAddress", () => ({
  useSelectedAddress: () => ({ selected: undefined }),
}));
vi.mock("@/lib/cart-context", () => ({
  useCart: () => ({ items: h.items, add: vi.fn(), updateQuantity: vi.fn() }),
}));
vi.mock("@/lib/pro-selection-context", () => ({
  useProSelection: () => ({ openProSelection: vi.fn() }),
}));

import { QuickAddButton } from "@/components/service/QuickAddButton";

const service = {
  id: "svc-a",
  name: "Deep clean",
  price: 499,
  variants: [{ id: "v1", label: "Studio", price: 499, duration: "45 min" }],
} as unknown as Parameters<typeof QuickAddButton>[0]["service"];

const PRICED = { service_id: "svc-a", from_price: 450, served: true };
const OFFLINE = { service_id: "svc-a", from_price: null, served: true };
const COMING_SOON = { service_id: "svc-a", from_price: null, served: false };

const add = () => screen.queryByRole("button", { name: "Add Deep clean to cart" });
const stepper = () => screen.queryByRole("button", { name: "Increase quantity" });

beforeEach(() => {
  h.point = { lat: 18.53, lng: 73.84 };
  h.rows = [];
  h.items = [];
});

describe("not in the cart (qty 0)", () => {
  it("a priced tile shows ADD", () => {
    h.rows = [PRICED];
    render(<QuickAddButton service={service} />);
    expect(add()).toBeInTheDocument();
  });

  it.each([
    ["No pros online right now", OFFLINE],
    ["Coming soon", COMING_SOON],
  ])("a '%s' tile shows no ADD (Notify me stands alone)", (_label, row) => {
    h.rows = [row];
    const { container } = render(<QuickAddButton service={service} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("keeps ADD while from-prices has no row yet (no flicker)", () => {
    h.rows = [];
    render(<QuickAddButton service={service} />);
    expect(add()).toBeInTheDocument();
  });

  it("keeps ADD with no point (no from-prices query at all)", () => {
    h.point = null;
    render(<QuickAddButton service={service} />);
    expect(add()).toBeInTheDocument();
  });
});

describe("already in the cart (qty > 0)", () => {
  it.each([
    ["priced", PRICED],
    ["No pros online", OFFLINE],
    ["Coming soon", COMING_SOON],
  ])("a %s tile keeps the stepper, so the line can still be removed", (_label, row) => {
    h.rows = [row];
    h.items = [{ serviceId: "svc-a", quantity: 1 }];
    render(<QuickAddButton service={service} />);
    expect(stepper()).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove Deep clean from cart" })).toBeInTheDocument();
    expect(add()).not.toBeInTheDocument();
  });
});
