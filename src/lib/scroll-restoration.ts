/**
 * Which routes the router's scroll restoration applies to.
 *
 * The "Request a new service" flow (SVC-438) keeps its step in `?step=`, so
 * each step is its own history entry. Restoration would put Back to step 1 at
 * the scroll Y the SP left it at (its Next button, at the bottom); the flow
 * scrolls each step to the top itself instead.
 *
 * The SP's request tracker opened with `?focus=<id>` (a push tap, SVC-439)
 * scrolls to that row itself. The router's reset-to-top runs after the route
 * renders, so with the list already cached it cancelled that scroll and left
 * the row under the bottom nav (seen on device). Without `focus` the tracker
 * restores like any list.
 */
export function restoresScroll({
  location,
}: {
  location: { pathname: string; search?: unknown };
}): boolean {
  if (location.pathname.startsWith("/provider/request-service")) return false;
  if (location.pathname === "/provider/service-requests" && hasFocus(location.search)) {
    return false;
  }
  return true;
}

function hasFocus(search: unknown): boolean {
  return typeof search === "object" && search !== null && "focus" in search && !!search.focus;
}
