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

  // FAILURE CAUGHT (SVC-439, device pass): the router's reset-to-top running
  // after the tracker scrolled to the pushed row, leaving it under the bottom
  // nav; or the opt-out leaking to the tracker without a focus (Back would
  // lose the SP's place in the list).
  it("is off for the request tracker only while it is focusing a row", () => {
    const tracker = "/provider/service-requests";
    expect(restoresScroll({ location: { pathname: tracker, search: { focus: "r1" } } })).toBe(
      false,
    );
    expect(restoresScroll({ location: { pathname: tracker, search: {} } })).toBe(true);
    expect(restoresScroll({ location: { pathname: tracker } })).toBe(true);
    expect(
      restoresScroll({ location: { pathname: "/provider/profile", search: { focus: "r1" } } }),
    ).toBe(true);
  });
});
