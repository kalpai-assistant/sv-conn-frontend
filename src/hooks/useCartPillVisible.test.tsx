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

import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  CART_PILL_BOTTOM,
  CART_PILL_TOP_REM,
  PAGE_PB_REM,
  SHELL_PB_REM,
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
  it("adds only the safe-area inset to the page's own padding, only while the pill shows", () => {
    // FAILURE CAUGHT: the last card sits under the pill on a gesture-nav phone
    // (inset not added), or a blank band is left under it (the SVC-532 device
    // pass saw 120 px when this added the full 9rem on top of the shell's pb-20).
    expect(cartPillPagePadding(false)).toBeUndefined();
    expect(cartPillPagePadding(true)?.paddingBottom).toBe(
      `calc(${PAGE_PB_REM}rem + env(safe-area-inset-bottom, 0px))`,
    );
  });

  it("clears the pill's top by at least 1rem with the shell and page paddings", () => {
    // FAILURE CAUGHT: someone grows the nav, the gap or the pill, and the last
    // card ends up under the pill. Shell + page both pad 5rem; the pill's top
    // is nav 4 + gap 0.5 + pill 3.5 = 8rem (plus the inset on both sides).
    expect(SHELL_PB_REM + PAGE_PB_REM - CART_PILL_TOP_REM).toBeGreaterThanOrEqual(1);
  });

  it("matches the pb-20 the shell and the pages actually use", () => {
    // FAILURE CAUGHT: the shell's or a page's pb-20 is removed or changed, and
    // the arithmetic above no longer describes the screen. Reads the source,
    // because the consumer shell is deep inside __root's auth and splash gates.
    const src = (file: string) => readFileSync(join(process.cwd(), "src", file), "utf8");
    expect(SHELL_PB_REM).toBe(5); // pb-20 = 5rem
    expect(src("routes/__root.tsx")).toContain(
      '"safe-top mx-auto max-w-md min-h-screen bg-background pb-20"',
    );
    expect(PAGE_PB_REM).toBe(5);
    expect(src("routes/index.tsx")).toMatch(
      /className="min-h-screen pb-20" style=\{cartPillPagePadding/,
    );
    expect(
      src("routes/category.$slug.tsx").match(
        /className="min-h-screen pb-20" style=\{cartPillPadding\}/g,
      ),
    ).toHaveLength(2);
  });

  it("puts the pill 8 px above the 4rem nav", () => {
    // FAILURE CAUGHT: the pill overlaps the bottom nav, or floats off it.
    expect(CART_PILL_BOTTOM).toBe("calc(4.5rem + env(safe-area-inset-bottom, 0px))");
  });
});
