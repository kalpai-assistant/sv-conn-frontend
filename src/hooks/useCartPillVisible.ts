/**
 * Whether the floating cart pill is on screen, and the room a page leaves for
 * it (SVC-532).
 *
 * One answer for both on purpose. CartFab shows the pill from this hook, and
 * Home and the category page pad their bottom from it, so the last card can't
 * end up under a pill the padding doesn't know about.
 *
 * The room under a page is two paddings stacked: the consumer shell's `pb-20`
 * (the `safe-top mx-auto max-w-md min-h-screen bg-background pb-20` div in
 * `src/routes/__root.tsx`) and the page's own `pb-20`. Together that's 10rem,
 * already 2rem more than the pill's top edge (nav + gap + pill = 8rem). So
 * while the pill shows, the page only adds the safe-area inset, which the
 * pill sits on and neither `pb-20` includes. The sizes are written once here
 * and both the pill's `bottom` and the page padding are built from them.
 */
import type { CSSProperties } from "react";
import { useLocation } from "@tanstack/react-router";
import { useCart } from "@/lib/cart-context";
import { showsCartFab } from "@/lib/nav-visibility";
import { useSoftKeyboardOpen } from "@/hooks/useSoftKeyboardOpen";

/** BottomNav's bar is `h-16`; its safe-area inset sits below that. */
const NAV_REM = 4;
/** The gap between the nav and the pill: 8 px. */
const GAP_REM = 0.5;
/** The pill is `h-14`. */
const PILL_REM = 3.5;
/** The consumer shell's `pb-20` in `__root.tsx`, under every page. */
export const SHELL_PB_REM = 5;
/** The page's own `pb-20` (Home, the category page). */
export const PAGE_PB_REM = 5;

const SAFE_AREA = "env(safe-area-inset-bottom, 0px)";

/** Where the pill's top edge sits above the screen's bottom, before the inset. */
export const CART_PILL_TOP_REM = NAV_REM + GAP_REM + PILL_REM;

/** The pill's `bottom`: on top of the nav, the gap, and the inset both sit on. */
export const CART_PILL_BOTTOM = `calc(${NAV_REM + GAP_REM}rem + ${SAFE_AREA})`;

/** The page's own padding plus the inset, so shell + page clears the pill on any phone. */
const PAGE_PADDING = `calc(${PAGE_PB_REM}rem + ${SAFE_AREA})`;

export function useCartPillVisible(): boolean {
  const { totalQuantity } = useCart();
  const { pathname } = useLocation();
  // A fixed element rides up on the keyboard and covers the field being typed
  // in; BottomNav hides for the same reason (SVC-412).
  const keyboardOpen = useSoftKeyboardOpen();
  return totalQuantity > 0 && showsCartFab(pathname) && !keyboardOpen;
}

/**
 * The page's bottom padding while the pill shows, as an inline style over the
 * page's own `pb-20`: the same 5rem plus the safe-area inset. Undefined when
 * the pill doesn't show (then `pb-20` alone, as on every tab).
 */
export function cartPillPagePadding(visible: boolean): CSSProperties | undefined {
  return visible ? { paddingBottom: PAGE_PADDING } : undefined;
}
