/**
 * Which routes belong to which role, and where the nav shows (SVC-273).
 *
 * `isProviderRoute` decides where the Android back button lands when there is
 * nothing left to pop. Getting it wrong is not a crash — the role guard in
 * `__root.tsx` would redirect a misrouted provider to `/provider` anyway — it
 * is a visible bounce through the consumer app, which is exactly the kind of
 * thing that reads as a glitch and is never filed as a bug.
 */
import { describe, expect, it } from "vitest";
import { isBottomNavHidden, isProRoute, isProviderRoute, showsCartFab } from "@/lib/nav-visibility";

describe("telling the two apps apart", () => {
  it("claims the provider root and everything under it", () => {
    expect(isProviderRoute("/provider")).toBe(true);
    expect(isProviderRoute("/provider/bookings")).toBe(true);
    expect(isProviderRoute("/provider/bookings/abc-123")).toBe(true);
    expect(isProviderRoute("/provider/profile")).toBe(true);
  });

  it("leaves consumer routes alone", () => {
    expect(isProviderRoute("/")).toBe(false);
    expect(isProviderRoute("/bookings")).toBe(false);
    expect(isProviderRoute("/profile")).toBe(false);
  });

  it("does not match a route that merely starts with the same letters", () => {
    // `startsWith("/provider")` alone would claim this. No such route exists
    // today, which is precisely why it would be missed later.
    expect(isProviderRoute("/providers-faq")).toBe(false);
  });
});

describe("the Pro app's routes (SVC-322)", () => {
  it("claims /pro and everything under it", () => {
    expect(isProRoute("/pro")).toBe(true);
    expect(isProRoute("/pro/jobs")).toBe(true);
    expect(isProRoute("/pro/jobs/abc-123")).toBe(true);
  });

  it("does not claim /profile or /provider, its nearest neighbours", () => {
    // `startsWith("/pro")` would claim both, and that is a real route each.
    expect(isProRoute("/profile")).toBe(false);
    expect(isProRoute("/provider")).toBe(false);
    expect(isProRoute("/provider/bookings")).toBe(false);
    expect(isProRoute("/")).toBe(false);
  });
});

describe("where the bottom nav hides", () => {
  it("still hides on the full-screen flows that own their own bottom", () => {
    // Unchanged by SVC-273 — listed so removing the provider tabs cannot
    // quietly take the consumer rules with it.
    expect(isBottomNavHidden("/tracking/abc")).toBe(true);
    expect(isBottomNavHidden("/service/plumbing")).toBe(true);
    expect(isBottomNavHidden("/provider/onboarding")).toBe(true);
    expect(isBottomNavHidden("/privacy")).toBe(true);
  });

  it("keeps showing on cart, which is a tab", () => {
    // It used to be hidden here, and the nav painted over Book & Pay (SVC-230).
    expect(isBottomNavHidden("/cart")).toBe(false);
  });
});

describe("where the cart pill shows (SVC-532)", () => {
  it("shows on Home and category pages, where items get added", () => {
    // FAILURE CAUGHT: the rule leaves out the browsing screens, and adding a
    // service gives no feedback beyond the tab badge, the bug SVC-532 fixes.
    expect(showsCartFab("/")).toBe(true);
    expect(showsCartFab("/category/plumber")).toBe(true);
    expect(showsCartFab("/category/ac-repair")).toBe(true);
    // The deep-link stub redirects to "/", which shows it too, so keeping it
    // here means the pill doesn't exit and re-enter during that redirect.
    expect(showsCartFab("/service/plumbing")).toBe(true);
  });

  it("never shows where a screen's own footer or another role owns the bottom", () => {
    // FAILURE CAUGHT: a broadened prefix (`startsWith("/")`, `"/c"`) puts the
    // pill over the cart's Book & pay button, or into the SP / Pro / admin apps.
    const off = [
      "/cart",
      "/bookings",
      "/profile",
      "/addresses",
      "/support",
      "/service-alerts",
      "/tracking/abc",
      "/provider",
      "/provider/bookings",
      "/pro",
      "/pro/jobs",
      "/admin",
      "/admin/bookings",
      "/privacy",
    ];
    for (const route of off) {
      expect(showsCartFab(route), route).toBe(false);
    }
  });
});
