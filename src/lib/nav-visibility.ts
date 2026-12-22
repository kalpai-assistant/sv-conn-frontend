/**
 * Where the bottom nav lives, and where the cart pill floats.
 *
 * Both answers used to be written out twice — once in `BottomNav`, once in
 * `CartFab` under a comment claiming "same hide list as BottomNav". They had
 * already drifted, and the drift is what let a real bug sit unnoticed: the nav
 * painted over the cart's Book & Pay button because BottomNav's own list was
 * missing `/cart` (fixed in SVC-230, b3c6527). CartFab behaved correctly
 * throughout — but its comment asserted the two lists agreed, so nobody
 * checked whether they did. One source of truth removes the place that
 * assertion could be wrong.
 */

/**
 * Routes that render no bottom nav: full-screen flows whose own CTA owns the
 * bottom of the screen, admin, and the public legal pages a logged-out
 * visitor can land on.
 *
 * `/cart` is deliberately NOT in this list. It used to be — the nav and the
 * Book & Pay CTA are both `fixed bottom-0 z-40` and the nav renders after
 * `<Outlet/>`, so at equal z-index it painted straight over the button. Now
 * that Cart is a tab, vanishing on the screen the tab navigates to would mean
 * the tab is never seen in its own active state; the CTA is offset above the
 * nav instead.
 */
export function isBottomNavHidden(pathname: string): boolean {
  return (
    pathname.startsWith("/tracking") ||
    pathname.startsWith("/service/") ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/provider/onboarding") ||
    pathname === "/privacy" ||
    pathname === "/terms" ||
    pathname === "/refund"
  );
}

/**
 * Is this a provider screen?
 *
 * Lives here with the other "what shape is this route" questions rather than
 * being re-derived at each call site. Used to decide which home a user belongs
 * to — the two roles have different roots, and sending a provider to "/" means
 * a visible bounce through the consumer app before the role guard corrects it.
 *
 * Deliberately a pathname test and not a role test: the hardware back handler
 * in `main.mobile.tsx` runs outside React and has no access to auth context.
 * The pathname is the honest signal there — someone standing on /provider/*
 * is a provider, because the role guard would have moved them otherwise.
 */
export function isProviderRoute(pathname: string): boolean {
  return pathname === "/provider" || pathname.startsWith("/provider/");
}

/**
 * Is this a Pro app screen (SVC-322)?
 *
 * Exact-or-slash on purpose, not `startsWith("/pro")`: that would also match
 * `/profile` and `/provider`, the two routes it sits nearest to.
 *
 * A pathname test for the same reason as `isProviderRoute` — the back handler
 * in `main.mobile.tsx` has no auth context. And it is the honest signal: the
 * root gate moves anyone who is not a Pro off these routes.
 */
export function isProRoute(pathname: string): boolean {
  return pathname === "/pro" || pathname.startsWith("/pro/");
}

/**
 * Where the floating cart pill shows (when the cart has items; see
 * `useCartPillVisible`).
 *
 * The browsing screens, where items get added: Home and the category page
 * (SVC-532). On them the pill sits above the nav, alongside the Cart tab's
 * badge. This reverses the earlier rule that the two never share a screen:
 * after an Add on a category page, a red "1" on the tab was the only feedback,
 * which is the gap SVC-532 closes.
 *
 * `/service/*` stays in: since SVC-290 it's a deep-link stub that opens the
 * service sheet and replaces the URL with `/`, which shows the pill too, so
 * the pill doesn't exit and re-enter during that redirect.
 *
 * Rule: never on a screen whose own footer owns the bottom (the cart's Book &
 * pay, tracking), never on the provider, Pro or admin apps, and never on the
 * other tab screens (bookings, profile).
 */
export function showsCartFab(pathname: string): boolean {
  return pathname === "/" || pathname.startsWith("/category/") || pathname.startsWith("/service/");
}
