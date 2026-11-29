import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api";
import {
  PICKER_SUGGESTIONS,
  SERVICE_REQUESTS_PENDING_COUNT_PATH,
  SR_REASON_MAX,
  canReviewServiceRequests,
  checkServiceRequestReason,
  isStaleRequestError,
  pickerRows,
  rejectErrorCopy,
  serviceRequestRecommendPath,
  serviceRequestRejectPath,
  serviceSearchPath,
  type SimilarService,
  formatMatch,
  formatPriceWithUnit,
  isLikelyDuplicate,
  serviceRequestPath,
  serviceRequestsPath,
  validateServiceRequestSearch,
  type ServiceSearchHit,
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

// -- SVC-442 -------------------------------------------------------------------

describe("checkServiceRequestReason", () => {
  // FAILURE CAUGHT: the console sending a reason the backend 422s, or blocking one it
  // accepts. The backend trims, then wants 1..500.
  it("trims, and refuses an empty or whitespace-only reason", () => {
    expect(checkServiceRequestReason("  Too vague \n")).toEqual({ ok: true, reason: "Too vague" });
    for (const blank of ["", "   ", "\n\t "]) {
      expect(checkServiceRequestReason(blank).ok).toBe(false);
    }
  });

  it("counts the limit after trimming", () => {
    expect(SR_REASON_MAX).toBe(500);
    const exact = "x".repeat(500);
    expect(checkServiceRequestReason(`  ${exact}\n`)).toEqual({ ok: true, reason: exact });
    expect(checkServiceRequestReason("x".repeat(501)).ok).toBe(false);
  });
});

const similar = (n: number): SimilarService[] =>
  Array.from({ length: n }, (_, i) => ({
    service_id: `s${i}`,
    service_name: `Service ${i}`,
    category_name: "Cleaning",
    score: 0.9 - i / 10,
    base_price: 100 + i,
    price_unit: "PER_VISIT",
  }));

const hit = (id: string): ServiceSearchHit => ({
  service_id: id,
  service_name: id,
  category_name: "Cleaning",
  base_price: 1,
  price_unit: "PER_VISIT",
});

describe("pickerRows", () => {
  // FAILURE CAUGHT: more than 3 suggestions, a 1-character query replacing them, or
  // suggestions shown over real search results.
  it("lists the top 3 similar services until 2 trimmed characters are typed", () => {
    expect(PICKER_SUGGESTIONS).toBe(3);
    for (const q of ["", " ", "w", "  w  "]) {
      expect(pickerRows(q, similar(5), [hit("r1")]).map((r) => r.service_id)).toEqual([
        "s0",
        "s1",
        "s2",
      ]);
    }
  });

  it("lists the search results from 2 characters, even when there are none", () => {
    expect(pickerRows("wi", similar(5), [hit("r1"), hit("r2")]).map((r) => r.service_id)).toEqual([
      "r1",
      "r2",
    ]);
    expect(pickerRows(" wi ", similar(5), [])).toEqual([]);
  });

  it("keeps only the fields a row shows", () => {
    expect(pickerRows("", similar(1), [])).toEqual([
      {
        service_id: "s0",
        service_name: "Service 0",
        category_name: "Cleaning",
        base_price: 100,
        price_unit: "PER_VISIT",
      },
    ]);
  });
});

describe("SVC-442 paths", () => {
  // FAILURE CAUGHT: a search per keystroke from the first character, an untrimmed or
  // unencoded q, or a typo in an action path that only the backend would notice.
  it("only searches from 2 trimmed characters, and encodes the query", () => {
    expect(serviceSearchPath("")).toBeNull();
    expect(serviceSearchPath(" w ")).toBeNull();
    expect(serviceSearchPath("  bath & tiles ")).toBe(
      "/admin/service-requests/service-search?q=bath+%26+tiles&limit=20",
    );
  });

  it("builds both reject paths on the encoded request id", () => {
    expect(serviceRequestRejectPath("a/b")).toBe("/admin/service-requests/a%2Fb/reject");
    expect(serviceRequestRecommendPath("sr-1")).toBe(
      "/admin/service-requests/sr-1/reject-with-recommendation",
    );
  });
});

describe("reject refusals", () => {
  // FAILURE CAUGHT: a bad recommended service treated as "someone else resolved it",
  // which would lock the dialog with only Close instead of letting the admin re-pick.
  it("treats 409, 404 and 403 as an out-of-date screen, and a bad service as not", () => {
    const conflict = new ApiError(409, "x", "SERVICE_REQUEST_NOT_PENDING", undefined, {
      status: "APPROVED",
    });
    const gone = new ApiError(404, "x", "SERVICE_REQUEST_NOT_FOUND");
    const forbidden = new ApiError(403, "x");
    const badService = new ApiError(422, "x", "RECOMMENDED_SERVICE_INVALID");
    expect([conflict, gone, forbidden].map(isStaleRequestError)).toEqual([true, true, true]);
    expect(isStaleRequestError(badService)).toBe(false);
    expect(isStaleRequestError(new Error("network"))).toBe(false);

    expect(rejectErrorCopy(conflict)).toMatch(/already resolved/);
    expect(rejectErrorCopy(badService)).toMatch(/Pick another/);
    expect(rejectErrorCopy(new Error("network"))).toMatch(/try again/);
  });
});
