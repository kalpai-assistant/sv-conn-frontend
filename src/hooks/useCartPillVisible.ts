/**
 * Whether the floating cart pill is on screen, and the room a page leaves for
 * it (SVC-532).
 *
 * One answer for both on purpose. CartFab shows the pill from this hook, and
 * Home and the category page pad their bottom from it, so the last card can't
 * end up under a pill the padding doesn't know about, or sit above a blank
 * band after the pill has gone.
 *
 * The pill sits 8 px above the bottom nav. The sizes it is placed from are
 * written once here and both the pill's `bottom` and the page padding are
 * built from them.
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
/** Room between the last card and the pill's top edge. */
const ROOM_REM = 1;

const SAFE_AREA = "env(safe-area-inset-bottom, 0px)";

/** The pill's `bottom`: on top of the nav, the gap, and the inset both sit on. */
export const CART_PILL_BOTTOM = `calc(${NAV_REM + GAP_REM}rem + ${SAFE_AREA})`;

const PAGE_PADDING = `calc(${NAV_REM + GAP_REM + PILL_REM + ROOM_REM}rem + ${SAFE_AREA})`;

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
 * page's own `pb-20` (which clears the nav alone). Undefined when it doesn't.
 */
export function cartPillPagePadding(visible: boolean): CSSProperties | undefined {
  return visible ? { paddingBottom: PAGE_PADDING } : undefined;
}
