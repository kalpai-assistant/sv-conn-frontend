/**
 * SVC-528: the Activity tab is gone, but /activity stays as a redirect to
 * /bookings, so an old link or a stored URL never lands on a 404.
 *
 * Driven through the real route tree and a memory history, because the part
 * worth pinning is what Back does afterwards, not only where the redirect
 * points.
 */
import { describe, expect, it } from "vitest";
import { createMemoryHistory, createRouter } from "@tanstack/react-router";

import { routeTree } from "@/routeTree.gen";

async function openActivityFromHome() {
  const history = createMemoryHistory({ initialEntries: ["/"] });
  const router = createRouter({ routeTree, history });
  await router.load();
  await router.navigate({ to: "/activity" });
  return { router, history };
}

describe("/activity", () => {
  // FAILURE CAUGHT: activity.tsx turned back into a page, or the redirect
  // pointing anywhere but /bookings, so an old link opens the wrong screen.
  it("lands on /bookings", async () => {
    const { router } = await openActivityFromHome();

    expect(router.state.location.pathname).toBe("/bookings");
  });

  // FAILURE CAUGHT: /activity left in the history, so Back from /bookings goes
  // to /activity, which redirects to /bookings again: Back looks broken. The
  // router replaces on a beforeLoad redirect by itself today (router-core
  // forces `replace: true`), so dropping our own flag doesn't fail this; a
  // router upgrade that stops doing that, or a redirect moved out of
  // beforeLoad into a pushing navigate(), would.
  it("leaves no /activity entry behind, so Back returns to the previous screen", async () => {
    const { router, history } = await openActivityFromHome();

    history.back();
    await router.load();

    expect(history.location.pathname).toBe("/");
  });
});
