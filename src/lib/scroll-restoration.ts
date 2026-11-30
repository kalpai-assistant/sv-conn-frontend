/**
 * Which routes the router's scroll restoration applies to.
 *
 * The "Request a new service" flow (SVC-438) keeps its step in `?step=`, so
 * each step is its own history entry. Restoration would put Back to step 1 at
 * the scroll Y the SP left it at (its Next button, at the bottom); the flow
 * scrolls each step to the top itself instead.
 */
export function restoresScroll({ location }: { location: { pathname: string } }): boolean {
  return !location.pathname.startsWith("/provider/request-service");
}
