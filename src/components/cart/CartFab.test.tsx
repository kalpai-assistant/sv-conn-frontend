/**
 * The floating cart pill (SVC-532, which put it on Home and category pages).
 *
 * SVC-417: no rupee figure while a line has no pro. The subtotal counts only
 * priced lines, so an all-"Choose a pro" cart would read "₹0".
 *
 * When it shows is `useCartPillVisible`'s job (useCartPillVisible.test); here
 * it's mocked visible and only what it says and links to is checked.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";

let cart = { totalQuantity: 1, subtotal: 0, needsProCount: 1 };
let reduceMotion = false;
let motionProps: Record<string, unknown> = {};

vi.mock("@/lib/cart-context", () => ({ useCart: () => cart }));
vi.mock("@/hooks/useCartPillVisible", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/hooks/useCartPillVisible")>()),
  useCartPillVisible: () => true,
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to, className }: { children?: ReactNode; to: string; className?: string }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
}));
vi.mock("framer-motion", () => ({
  AnimatePresence: ({ children }: { children: ReactNode }) => <>{children}</>,
  useReducedMotion: () => reduceMotion,
  motion: {
    div: ({ children, ...props }: { children?: ReactNode } & Record<string, unknown>) => {
      motionProps = props;
      return <div>{children}</div>;
    },
  },
}));

import { CartFab } from "@/components/cart/CartFab";

beforeEach(() => {
  cart = { totalQuantity: 1, subtotal: 0, needsProCount: 1 };
  reduceMotion = false;
  motionProps = {};
});

describe("CartFab", () => {
  it("says 'Choose a pro' instead of ₹0 when a line has no pro", () => {
    render(<CartFab />);
    expect(screen.getByText("Choose a pro")).toBeTruthy();
    expect(screen.queryByText(/₹/)).toBeNull();
  });

  it("shows the subtotal once every line has a pro", () => {
    cart = { totalQuantity: 2, subtotal: 900, needsProCount: 0 };
    render(<CartFab />);
    expect(screen.getByText("₹900")).toBeTruthy();
  });

  it("counts one item and several through the plural keys", () => {
    // FAILURE CAUGHT: a miswired plural key renders "1 items", or the raw key
    // "cartPill.items" on the pill.
    cart = { totalQuantity: 1, subtotal: 499, needsProCount: 0 };
    const { unmount } = render(<CartFab />);
    expect(screen.getByText("1 item")).toBeTruthy();
    unmount();
    cart = { totalQuantity: 3, subtotal: 1697, needsProCount: 0 };
    render(<CartFab />);
    expect(screen.getByText("3 items")).toBeTruthy();
  });

  it("is one link to the cart, named by its count, total and action", () => {
    // FAILURE CAUGHT: only part of the pill is tappable, or a screen reader
    // hears an unlabelled link (or the arrow icon) instead of what's in the cart.
    cart = { totalQuantity: 2, subtotal: 1697, needsProCount: 0 };
    render(<CartFab />);
    expect(screen.getAllByRole("link")).toHaveLength(1);
    const link = screen.getByRole("link", { name: /^2 items · ₹1,697\s*View cart$/ });
    expect(link.getAttribute("href")).toBe("/cart");
  });

  it("drops the slide under reduced motion", () => {
    // FAILURE CAUGHT: the pill still springs up 100 px for someone who asked
    // the OS for less motion.
    const { unmount } = render(<CartFab />);
    expect(motionProps.initial).toMatchObject({ y: 100 });
    unmount();
    reduceMotion = true;
    render(<CartFab />);
    expect(motionProps.initial).not.toHaveProperty("y");
    expect(motionProps.exit).not.toHaveProperty("y");
  });
});
