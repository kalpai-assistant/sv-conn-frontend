import { describe, expect, it } from "vitest";
import { restoresScroll } from "@/lib/scroll-restoration";

describe("restoresScroll", () => {
  // FAILURE CAUGHT: the opt-out widening to other routes (every list would
  // lose its scroll position on Back) or the request flow losing it (Back to
  // step 1 opens scrolled to the bottom, seen on device).
  it("is off only for the request-service flow", () => {
    expect(restoresScroll({ location: { pathname: "/provider/request-service" } })).toBe(false);
    expect(restoresScroll({ location: { pathname: "/provider/profile" } })).toBe(true);
    expect(restoresScroll({ location: { pathname: "/" } })).toBe(true);
    expect(restoresScroll({ location: { pathname: "/bookings" } })).toBe(true);
  });
});
