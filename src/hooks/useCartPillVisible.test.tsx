/**
 * When the cart pill shows, and the page padding that goes with it (SVC-532).
 *
 * CartFab and the pages it floats over both read `useCartPillVisible`, so the
 * pill and the room left for it can't disagree. These tests pin the three
 * things that hook decides beyond the route rule (nav-visibility.test).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";

const cart = { totalQuantity: 2 };
let pathname = "/";
let keyboardOpen = false;

vi.mock("@/lib/cart-context", () => ({ useCart: () => cart }));
vi.mock("@tanstack/react-router", () => ({ useLocation: () => ({ pathname }) }));
vi.mock("@/hooks/useSoftKeyboardOpen", () => ({ useSoftKeyboardOpen: () => keyboardOpen }));

import {
  CART_PILL_BOTTOM,
  cartPillPagePadding,
  useCartPillVisible,
} from "@/hooks/useCartPillVisible";

beforeEach(() => {
  cart.totalQuantity = 2;
  pathname = "/";
  keyboardOpen = false;
});

describe("useCartPillVisible", () => {
  it("shows on Home with items in the cart", () => {
    expect(renderHook(() => useCartPillVisible()).result.current).toBe(true);
  });

  it("hides while the keyboard is open", () => {
    // FAILURE CAUGHT: the fixed pill rides up on the keyboard and covers the
    // field being typed in, as the nav did before SVC-412.
    keyboardOpen = true;
    expect(renderHook(() => useCartPillVisible()).result.current).toBe(false);
  });

  it("hides with an empty cart", () => {
    // FAILURE CAUGHT: a "0 items · View cart" pill that leads to an empty cart.
    cart.totalQuantity = 0;
    expect(renderHook(() => useCartPillVisible()).result.current).toBe(false);
  });

  it("hides off the browsing routes", () => {
    // FAILURE CAUGHT: the hook ignores the route rule and the pill lands on
    // the cart, over Book & pay.
    pathname = "/cart";
    expect(renderHook(() => useCartPillVisible()).result.current).toBe(false);
  });
});

describe("cartPillPagePadding", () => {
  it("leaves room above the pill only while it shows", () => {
    // FAILURE CAUGHT: the last card scrolls under the pill (no padding), or a
    // blank band stays at the bottom after the pill goes (padding stuck on).
    expect(cartPillPagePadding(false)).toBeUndefined();
    const padding = cartPillPagePadding(true)?.paddingBottom;
    // nav 4 + gap 0.5 + pill 3.5 + room 1 = 9rem, plus the inset both sit on.
    expect(padding).toBe("calc(9rem + env(safe-area-inset-bottom, 0px))");
  });

  it("puts the pill 8 px above the 4rem nav", () => {
    // FAILURE CAUGHT: the pill overlaps the bottom nav, or floats off it.
    expect(CART_PILL_BOTTOM).toBe("calc(4.5rem + env(safe-area-inset-bottom, 0px))");
  });
});
