/**
 * SVC-551: the cart footer shows the total with "View bill" beside a
 * "Book & pay" / "Book" button, and only while the cart has a total.
 *
 * Unlike the other cart suites this one renders the REAL PricingBreakdown,
 * because the point is that the footer figure and the bill's Total agree.
 * framer-motion is reduced to pass-through so the chip → panel swap doesn't
 * wait on an exit animation jsdom never finishes.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import type { CartLineItem } from "@/lib/cart-context";
import type { Service } from "@/lib/mock-data";

let cartItems: CartLineItem[] = [];
let catalogue: Service[] | undefined;
let lastMethod: "online" | "cash" = "cash";
const reduceMotion = vi.fn<() => boolean | null>(() => false);

vi.mock("framer-motion", async (importOriginal) => {
  const React = await import("react");
  const actual = await importOriginal<typeof import("framer-motion")>();
  type MotionProps = React.HTMLAttributes<HTMLElement> & {
    children?: React.ReactNode;
    initial?: unknown;
    animate?: unknown;
    exit?: unknown;
    variants?: unknown;
    transition?: unknown;
  };
  const strip = ({
    initial: _i,
    animate: _a,
    exit: _e,
    variants: _v,
    transition: _t,
    ...rest
  }: MotionProps) => rest;
  return {
    ...actual,
    AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
    motion: new Proxy(
      {},
      {
        get:
          (_t, tag: string) =>
          ({ children, ...rest }: MotionProps) =>
            React.createElement(tag, strip(rest), children),
      },
    ),
    useReducedMotion: () => reduceMotion(),
  };
});

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (opts: unknown) => opts,
  Link: ({ children, ...rest }: { children?: ReactNode }) => <a {...rest}>{children}</a>,
  useNavigate: () => vi.fn(),
  useSearch: () => ({}),
}));
vi.mock("@/lib/cart-context", () => ({
  useCart: () => ({
    items: cartItems,
    subtotal: cartItems.reduce((s, i) => (i.spId ? s + i.unitPrice * i.quantity : s), 0),
    needsProCount: cartItems.filter((i) => !i.spId).length,
    totalQuantity: cartItems.reduce((n, i) => n + i.quantity, 0),
    updateQuantity: vi.fn(),
    remove: vi.fn(),
    clear: vi.fn(),
    applyPriceChanges: vi.fn(),
    clearPro: vi.fn(),
  }),
}));
vi.mock("@tanstack/react-query", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-query")>()),
  useQueryClient: () => ({ removeQueries: vi.fn() }),
}));
vi.mock("@/lib/pro-selection-context", () => ({
  useProSelection: () => ({ openProSelection: vi.fn(), closeProSelection: vi.fn() }),
}));
vi.mock("@/hooks/useApi", () => ({ useServices: () => ({ data: catalogue }) }));
vi.mock("@/lib/auth-context", () => ({
  useAuth: () => ({ user: { id: "u-1", name: "Tester" } }),
}));
const ADDRESS = { id: "addr-1", label: "home", full: "Karve Nagar" };
vi.mock("@/hooks/useSelectedAddress", () => ({
  useSelectedAddress: () => ({
    selected: ADDRESS,
    setSelectedId: vi.fn(),
    addresses: [ADDRESS],
    isLoading: false,
  }),
}));
vi.mock("@/hooks/useBookAndPay", () => ({
  useBookAndPay: () => ({ bookAndPay: vi.fn(), isBusy: false }),
}));
vi.mock("@/components/SavedAddressesSheet", () => ({ SavedAddressesSheet: () => null }));
vi.mock("@/components/cart/SlotPickerSheet", () => ({ SlotPickerSheet: () => null }));
// The real sheet validates against the API; here it only hands the cart a
// ₹100 coupon, which is all the footer/bill agreement needs.
vi.mock("@/components/cart/CouponsSheet", () => ({
  CouponsSheet: (props: { onApplied: (code: string, discount: number) => void }) => (
    <button type="button" onClick={() => props.onApplied("SAVE100", 100)}>
      test-apply-coupon
    </button>
  ),
}));
vi.mock("@/components/AccountAvatar", () => ({ AccountAvatar: () => null }));
vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));
vi.mock("@/lib/last-payment-method", () => ({
  readLastPaymentMethod: () => lastMethod,
  writeLastPaymentMethod: vi.fn(),
}));

import { CHOOSE_PRO_FOR_EACH, CartPage, REMOVE_UNAVAILABLE } from "@/routes/cart";

const WASH: Service = {
  id: "svc-wash",
  name: "Car wash",
  categoryId: "c1",
  categoryName: "Vehicle",
  description: "",
  price: 399,
  payout: 300,
  duration: "45 min",
  variants: [{ id: "v-suv", label: "SUV", subcategory: null, price: 599, payout: 450 }],
};

const noProLine = (): CartLineItem => ({
  serviceId: "svc-wash",
  variantId: "v-suv",
  variantLabel: "SUV",
  name: "Car wash",
  unitPrice: 599,
  quantity: 1,
});

// 2 × ₹450 = ₹900.
const proLine = (): CartLineItem => ({
  ...noProLine(),
  unitPrice: 450,
  quantity: 2,
  spId: "sp-a",
  spName: "Rakesh",
  quotedPrice: 450,
  quotedAt: "2026-11-17T10:00:00Z",
  serviceVariantId: "v-suv",
  outsideRecommendedRange: false,
});

const scrollIntoView = vi.fn();

function footer() {
  return screen.getByTestId("cart-footer");
}

async function openBillFromFooter() {
  await userEvent.click(within(footer()).getByRole("button", { name: /view bill/i }));
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  reduceMotion.mockReturnValue(false);
  lastMethod = "cash";
  catalogue = [WASH];
  cartItems = [proLine()];
  Element.prototype.scrollIntoView = scrollIntoView;
});

afterEach(() => {
  delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
});

describe("footer total", () => {
  it("equals the bill's Total without a coupon", async () => {
    // FAILURE CAUGHT: the footer and the bill compute the total from different
    // sources (e.g. the footer counts a line the bill leaves out), so the
    // customer sees two different amounts.
    render(<CartPage />);
    await openBillFromFooter();

    const billTotal = within(screen.getByTestId("pricing-line-total")).getByText(/₹/).textContent;
    expect(billTotal).toContain("₹900");
    expect(within(footer()).getByTestId("cart-footer-total")).toHaveTextContent(billTotal!);
  });

  it("equals the bill's Total with a coupon applied", async () => {
    // FAILURE CAUGHT: the footer shows the subtotal, not subtotal − discount,
    // after a coupon is applied.
    render(<CartPage />);
    await userEvent.click(screen.getByText("Apply coupon"));
    await userEvent.click(screen.getByRole("button", { name: "test-apply-coupon" }));
    await openBillFromFooter();

    const billTotal = within(screen.getByTestId("pricing-line-total")).getByText(/₹/).textContent;
    expect(billTotal).toContain("₹800");
    expect(within(footer()).getByTestId("cart-footer-total")).toHaveTextContent(billTotal!);
  });
});

describe("View bill", () => {
  it("is one button named by the total, scrolls to the bill and opens it", async () => {
    // FAILURE CAUGHT: View bill only scrolls (the bill stays a closed chip),
    // or only opens it off-screen; or the total and the link are separate
    // tap targets, one of them under 44 px.
    render(<CartPage />);
    expect(screen.queryByTestId("pricing-breakdown-panel")).toBeNull();

    const viewBill = within(footer()).getByRole("button", { name: "₹900, View bill" });
    expect(within(viewBill).queryByRole("button")).toBeNull();
    await userEvent.click(viewBill);

    expect(screen.getByTestId("pricing-breakdown-panel")).toBeInTheDocument();
    expect(scrollIntoView).toHaveBeenCalledWith(
      expect.objectContaining({ block: "start", behavior: "smooth" }),
    );
  });

  it("jumps instead of scrolling smoothly under reduced motion", async () => {
    // FAILURE CAUGHT: a smooth scroll that ignores prefers-reduced-motion.
    reduceMotion.mockReturnValue(true);
    render(<CartPage />);
    await openBillFromFooter();

    expect(scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ behavior: "auto" }));
  });

  it("comes back closed after the total goes away and returns", async () => {
    // FAILURE CAUGHT: with the open state lifted into the cart, a bill that
    // unmounts (a line loses its pro) comes back open, where today it comes
    // back closed.
    const { rerender } = render(<CartPage />);
    await openBillFromFooter();
    expect(screen.getByTestId("pricing-breakdown-panel")).toBeInTheDocument();

    cartItems = [noProLine()];
    rerender(<CartPage />);
    expect(screen.queryByTestId("pricing-breakdown-panel")).toBeNull();

    cartItems = [proLine()];
    rerender(<CartPage />);
    expect(screen.getByTestId("pricing-breakdown-chip")).toBeInTheDocument();
    expect(screen.queryByTestId("pricing-breakdown-panel")).toBeNull();
  });
});

describe("two different pros", () => {
  it("keeps today's footer, and the bill opened by its chip stays open", async () => {
    // FAILURE CAUGHT: the open-state reset tied to the footer-total condition
    // closes a bill that is still on screen; or a total shown next to the
    // "Choose a pro for each service" message.
    catalogue = [WASH, { ...WASH, id: "svc-other", name: "Polish" }];
    cartItems = [proLine(), { ...proLine(), serviceId: "svc-other" }];
    const { rerender } = render(<CartPage />);
    await userEvent.click(screen.getByTestId("pricing-breakdown-chip"));
    expect(screen.getByTestId("pricing-breakdown-panel")).toBeInTheDocument();

    // The second line moves to another pro: the bill stays on screen, the
    // footer total goes.
    cartItems = [proLine(), { ...proLine(), serviceId: "svc-other", spId: "sp-b" }];
    rerender(<CartPage />);

    expect(within(footer()).queryByTestId("cart-footer-total")).toBeNull();
    expect(within(footer()).getByRole("button")).toHaveTextContent(CHOOSE_PRO_FOR_EACH);
    expect(screen.getByTestId("pricing-breakdown-panel")).toBeInTheDocument();
  });
});

describe("no total", () => {
  it("shows no total or View bill while a line has no pro", () => {
    // FAILURE CAUGHT: a partial subtotal (only the lines with a pro) shown in
    // the footer as if it were the bill.
    cartItems = [proLine(), { ...noProLine(), serviceId: "svc-other" }];
    catalogue = [WASH, { ...WASH, id: "svc-other", name: "Polish" }];
    render(<CartPage />);

    expect(within(footer()).queryByTestId("cart-footer-total")).toBeNull();
    expect(within(footer()).queryByText(/view bill/i)).toBeNull();
    expect(within(footer()).getByRole("button")).toHaveTextContent(CHOOSE_PRO_FOR_EACH);
  });

  it("shows no total or View bill while a line is unavailable", () => {
    // FAILURE CAUGHT: the same, for a line whose service left the catalogue.
    catalogue = [{ ...WASH, id: "svc-other" }];
    render(<CartPage />);

    expect(within(footer()).queryByTestId("cart-footer-total")).toBeNull();
    expect(within(footer()).queryByText(/view bill/i)).toBeNull();
    expect(within(footer()).getByRole("button")).toHaveTextContent(REMOVE_UNAVAILABLE);
  });
});

describe("button text", () => {
  it("reads 'Book & pay' for online and carries no amount", () => {
    // FAILURE CAUGHT: the amount left on the button beside the footer total,
    // or the labels swapped between payment methods.
    lastMethod = "online";
    render(<CartPage />);
    const book = within(footer()).getByRole("button", { name: /^book/i });
    expect(book).toHaveTextContent(/^Book & pay$/);
  });

  it("reads 'Book' for cash and carries no amount", () => {
    lastMethod = "cash";
    render(<CartPage />);
    const book = within(footer()).getByRole("button", { name: /^book/i });
    expect(book).toHaveTextContent(/^Book$/);
  });
});

describe("cancellation notice (SVC-554)", () => {
  it("states the ₹49 fee, only for paying online, and links the policy", () => {
    // FAILURE CAUGHT: an amount other than the one charged (it said ₹50), or a
    // fee announced to cash customers, who never pay one.
    render(<CartPage />);

    const link = screen.getByText("cancellation policy");
    expect(link.closest("p")).toHaveTextContent(
      "Free cancellation until a pro is assigned. ₹49 fee after that if you pay online. See our cancellation policy.",
    );
    expect(link).toHaveAttribute("to", "/refund");
  });
});
