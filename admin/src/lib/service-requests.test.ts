import { describe, expect, it } from "vitest";
import {
  SERVICE_REQUESTS_PENDING_COUNT_PATH,
  canReviewServiceRequests,
  formatMatch,
  formatPriceWithUnit,
  isLikelyDuplicate,
  serviceRequestPath,
  serviceRequestsPath,
  validateServiceRequestSearch,
} from "@/lib/service-requests";

describe("validateServiceRequestSearch", () => {
  // FAILURE CAUGHT: a bad value kept by the router's merge, or a default written into the URL.
  it("keeps known non-default values", () => {
    expect(validateServiceRequestSearch({ tab: "rejected", sort: "sp", page: 3 })).toEqual({
      tab: "rejected",
      sort: "sp",
      page: 3,
    });
  });

  it("turns defaults into undefined so they stay out of the URL", () => {
    expect(validateServiceRequestSearch({ tab: "pending", sort: "newest", page: 1 })).toEqual({
      tab: undefined,
      sort: undefined,
      page: undefined,
    });
  });

  it("turns unknown or malformed values into undefined", () => {
    expect(validateServiceRequestSearch({ tab: "PENDING", sort: "oldest", page: "2" })).toEqual({
      tab: undefined,
      sort: undefined,
      page: undefined,
    });
    for (const page of [0, -1, 2.5, Number.MAX_SAFE_INTEGER + 2, null]) {
      expect(validateServiceRequestSearch({ page }).page).toBeUndefined();
    }
  });
});

describe("paths", () => {
  // FAILURE CAUGHT: the list asking for the wrong status/sort, or no per_page, which
  // the pager's "a full page means there may be more" rule depends on.
  it("asks the list for the tab, sort, page and page size", () => {
    const url = new URL(serviceRequestsPath("rejected", "category", 2), "http://x");
    expect(url.pathname).toBe("/admin/service-requests");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      status: "rejected",
      sort: "category",
      page: "2",
      per_page: "50",
    });
  });

  it("encodes the id in the detail path", () => {
    expect(serviceRequestPath("a/b")).toBe("/admin/service-requests/a%2Fb");
  });

  it("counts pending requests for the badge", () => {
    expect(SERVICE_REQUESTS_PENDING_COUNT_PATH).toBe(
      "/admin/service-requests/count?status=pending",
    );
  });
});

describe("scores", () => {
  // FAILURE CAUGHT: a raw 0..1 score on screen, which means nothing to ops.
  it("shows a whole-percent match", () => {
    expect(formatMatch(0.58)).toBe("58% match");
    expect(formatMatch(0.8123)).toBe("81% match");
    expect(formatMatch(0.4)).toBe("40% match");
  });

  // FAILURE CAUGHT: the ⚠ worked out on a different number from the text, so the
  // two disagree on the edge. 0.755 * 100 is exactly 75.5 in this engine, so it
  // reads "76% match" and carries the ⚠.
  it("puts the ⚠ exactly where the shown match is above 75%", () => {
    const edge = [0.75, 0.752, 0.7549, 0.755, 0.76, 0.42].map((s) => [
      formatMatch(s),
      isLikelyDuplicate(s),
    ]);
    expect(edge).toEqual([
      ["75% match", false],
      ["75% match", false],
      ["75% match", false],
      ["76% match", true],
      ["76% match", true],
      ["42% match", false],
    ]);
  });
});

describe("formatPriceWithUnit", () => {
  // FAILURE CAUGHT: a price shown without its unit, or not in rupees.
  it("shows rupees and the unit", () => {
    expect(formatPriceWithUnit(299, "PER_VISIT")).toBe("₹299 per visit");
    expect(formatPriceWithUnit(1499.5, "PER_SQFT")).toBe("₹1,499.50 per sq ft");
  });
});

describe("canReviewServiceRequests", () => {
  // FAILURE CAUGHT: support given the action panel.
  it("lets admin and ops act, not support", () => {
    expect(canReviewServiceRequests("admin")).toBe(true);
    expect(canReviewServiceRequests("ops")).toBe(true);
    expect(canReviewServiceRequests("support")).toBe(false);
  });
});
