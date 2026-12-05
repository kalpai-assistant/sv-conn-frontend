import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api";
import type { CatalogCategoryNode } from "@/lib/catalog";
import {
  clearBanErrorCopy,
  clearBanPath,
  finalCategoryIfMoved,
  APPROVE_DEFAULT_DURATION,
  APPROVE_DEFAULT_PCT,
  approveCategoryGroups,
  approveErrorCopy,
  approveFormFrom,
  approvePreview,
  serviceRequestApprovePath,
  validateApproveForm,
  type ApproveForm,
  type ServiceRequestDetail,
  type ServiceRequestRow,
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

// -- SVC-441: approve -------------------------------------------------------------

function category(
  id: string,
  { active = true, children = [] as CatalogCategoryNode[] } = {},
): CatalogCategoryNode {
  return {
    id,
    name: id,
    slug: id,
    description: null,
    icon_key: null,
    sort_order: 0,
    is_active: active,
    parent_id: null,
    children,
    services: [],
  };
}

// Cleaning holds services; Repairs holds an active and an inactive sub-category;
// Old is inactive.
const CATEGORIES = [
  category("cleaning"),
  category("repairs", {
    children: [category("plumbing"), category("masonry", { active: false })],
  }),
  category("old", { active: false }),
];

function requestDetail(overrides: Partial<ServiceRequestDetail> = {}): ServiceRequestDetail {
  return {
    id: "sr-1",
    status: "PENDING",
    proposed_name: "Window cleaning",
    proposed_description: "Indoor and outdoor windows.",
    proposed_price: 299.5,
    proposed_price_unit: "PER_SQFT",
    category_id: "cleaning",
    category_name: "cleaning",
    created_at: "2026-11-26T09:30:00Z",
    sp: {
      user_id: "u-1",
      display_name: "Rakesh Services",
      business_name: "Rakesh Services",
      name: "Rakesh",
      phone: "+919800000001",
      kyc_status: "submitted",
      is_active: true,
      active_ban: null,
    },
    rejection_reason: null,
    recommended_service_id: null,
    recommended_service_name: null,
    created_service_id: null,
    created_service_name: null,
    created_service_category_id: null,
    created_service_category_name: null,
    resolved_at: null,
    similar_services: [],
    similar_pending: [],
    ...overrides,
  };
}

function approveForm(overrides: Partial<ApproveForm> = {}): ApproveForm {
  return {
    name: "  Window cleaning  ",
    category_id: "cleaning",
    description: "Indoor and outdoor windows.",
    price_unit: "PER_VISIT",
    base_price: "299",
    min_qty: "",
    duration_minutes: "90",
    commission_pct: "30",
    ...overrides,
  };
}

describe("serviceRequestApprovePath", () => {
  // FAILURE CAUGHT: approve posting to another route, or an id breaking out of the path.
  it("posts to the request's /approve", () => {
    expect(serviceRequestApprovePath("sr/1")).toBe("/admin/service-requests/sr%2F1/approve");
  });
});

describe("approveCategoryGroups", () => {
  // FAILURE CAUGHT: the select offering a parent or an inactive category, which the
  // backend refuses for a new active service.
  it("lists only active categories that hold services, grouped by L1", () => {
    expect(
      approveCategoryGroups(CATEGORIES).map((group) => ({
        label: group.label,
        ids: group.options.map((option) => option.id),
      })),
    ).toEqual([
      { label: "cleaning", ids: ["cleaning"] },
      { label: "repairs", ids: ["plumbing"] },
    ]);
  });
});

describe("approveFormFrom", () => {
  // FAILURE CAUGHT: the defaults drifting from an hour and 30%, or the SP's price,
  // unit, name or description not carried into the dialog.
  it("starts from the proposal, an hour and 30%", () => {
    expect(approveFormFrom(requestDetail(), CATEGORIES)).toEqual({
      name: "Window cleaning",
      category_id: "cleaning",
      description: "Indoor and outdoor windows.",
      price_unit: "PER_SQFT",
      base_price: "299.5",
      min_qty: "",
      duration_minutes: "60",
      commission_pct: "30",
    });
    expect([APPROVE_DEFAULT_DURATION, APPROVE_DEFAULT_PCT]).toEqual(["60", "30"]);
  });

  // FAILURE CAUGHT: a proposed category that can't take the service left selected,
  // so the first Approve is refused.
  it.each([["repairs"], ["masonry"], ["old"], ["gone"]])(
    "leaves the category blank when %s can't take a service",
    (id) => {
      expect(approveFormFrom(requestDetail({ category_id: id }), CATEGORIES).category_id).toBe("");
    },
  );
});

describe("validateApproveForm", () => {
  // FAILURE CAUGHT: an extra key (is_active, icon_key, is_sensitive) in the body,
  // which the backend's extra="forbid" refuses on every approve; or the name sent
  // untrimmed.
  it("builds exactly the approve body", () => {
    const check = validateApproveForm(approveForm(), CATEGORIES);
    expect(check).toEqual({
      ok: true,
      values: {
        name: "Window cleaning",
        description: "Indoor and outdoor windows.",
        category_id: "cleaning",
        price_unit: "PER_VISIT",
        base_price: 299,
        duration_minutes: 90,
        min_qty: null,
        commission_pct: 30,
      },
    });
  });

  // FAILURE CAUGHT: a leftover min qty sent for PER_VISIT (backend 422), a blank
  // description sent as "" instead of null, or min qty dropped for PER_SQFT.
  it("sends min qty only for its units, and a blank description as null", () => {
    const visit = validateApproveForm(
      approveForm({ min_qty: "100", description: "  " }),
      CATEGORIES,
    );
    expect(visit.ok && [visit.values.min_qty, visit.values.description]).toEqual([null, null]);
    const sqft = validateApproveForm(
      approveForm({ price_unit: "PER_SQFT", min_qty: "100", commission_pct: "33.33" }),
      CATEGORIES,
    );
    expect(sqft.ok && [sqft.values.min_qty, sqft.values.commission_pct]).toEqual([100, 33.33]);
  });

  // FAILURE CAUGHT: a percent the backend refuses reaching it (100, 3 dp, blank).
  it.each([
    ["100", "At least 0 and below 100."],
    ["12.345", "At most 2 decimal places."],
    ["", "Enter the commission %."],
    ["-1", "Enter a number."],
  ])("refuses commission %j", (pct, error) => {
    expect(validateApproveForm(approveForm({ commission_pct: pct }), CATEGORIES)).toEqual({
      ok: false,
      errors: { commission_pct: error },
    });
  });

  // FAILURE CAUGHT: the catalog's service rules not applied to approve, so a name,
  // category, duration or missing min qty only fails at the backend.
  it("applies the catalog's service rules, next to a bad percent", () => {
    const check = validateApproveForm(
      approveForm({
        name: "ab",
        category_id: "repairs",
        price_unit: "PER_HOUR",
        min_qty: "",
        duration_minutes: "14",
        commission_pct: "100",
      }),
      CATEGORIES,
    );
    expect(check.ok).toBe(false);
    expect(!check.ok && Object.keys(check.errors).sort()).toEqual([
      "category_id",
      "commission_pct",
      "duration_minutes",
      "min_qty",
      "name",
    ]);
  });

  // FAILURE CAUGHT: an inactive category accepted, since approve always makes an
  // active service.
  it("refuses an inactive category", () => {
    const check = validateApproveForm(approveForm({ category_id: "masonry" }), CATEGORIES);
    expect(!check.ok && check.errors.category_id).toMatch(/inactive/);
  });
});

describe("approvePreview", () => {
  // FAILURE CAUGHT: the preview rounding differently from the backend's split_at_pct
  // (half up to paise), so the admin approves a split that isn't what's stored.
  it("matches split_at_pct, and waits for a price and percent", () => {
    expect(approvePreview(approveForm({ base_price: "299", commission_pct: "30" }))).toEqual({
      commission: 89.7,
      payout: 209.3,
    });
    expect(approvePreview(approveForm({ base_price: "299.99", commission_pct: "33.33" }))).toEqual({
      commission: 99.99,
      payout: 200,
    });
    expect(approvePreview(approveForm({ base_price: "" }))).toBeNull();
    expect(approvePreview(approveForm({ commission_pct: "100" }))).toBeNull();
  });
});

describe("approve refusals", () => {
  // FAILURE CAUGHT: a 409 NOT_PENDING shown as a generic error (no refetch, so the
  // admin can approve again), a 403 saying "reject", or a catalog refusal treated
  // as an out-of-date screen and locking the dialog.
  it("tells stale requests, roles and catalog refusals apart", () => {
    const conflict = new ApiError(409, "x", "SERVICE_REQUEST_NOT_PENDING");
    const taken = new ApiError(409, "A service with this name exists", "CATALOG_NAME_TAKEN");
    expect(approveErrorCopy(conflict)).toMatch(/already resolved/);
    expect(isStaleRequestError(conflict)).toBe(true);
    expect(approveErrorCopy(new ApiError(403, "x"))).toBe(
      "Your role can't approve service requests.",
    );
    expect(approveErrorCopy(taken)).toBe("A service with this name exists");
    expect(isStaleRequestError(taken)).toBe(false);
    expect(approveErrorCopy(new Error("network"))).toMatch(/Try again/);
  });
});

describe("SVC-508: final category and clearing a ban", () => {
  const row = (over: Partial<ServiceRequestRow>): ServiceRequestRow => ({
    id: "r1",
    status: "APPROVED",
    proposed_name: "Window cleaning",
    category_id: "c1",
    category_name: "Cleaning",
    created_service_category_name: "Window care",
    sp_user_id: "u1",
    sp_display_name: "Rakesh",
    created_at: "2026-11-26T09:30:00Z",
    ...over,
  });

  it("shows the final category on a list row only when approve moved it", () => {
    // Fails if: every approved row repeats its category, or a moved one hides it.
    expect(finalCategoryIfMoved(row({}))).toBe("Window care");
    expect(finalCategoryIfMoved(row({ created_service_category_name: "Cleaning" }))).toBeNull();
    expect(
      finalCategoryIfMoved(row({ status: "PENDING", created_service_category_name: null })),
    ).toBeNull();
  });

  it("posts the clear to the SP's ban, id encoded", () => {
    expect(clearBanPath("u 1")).toBe("/admin/service-requests/sps/u%201/clear-ban");
  });

  it("says why a clear was refused", () => {
    // Fails if: a 409 (already ended) reads like a failure to retry.
    expect(clearBanErrorCopy(new ApiError(409, "x", "SP_BAN_NOT_ACTIVE"))).toBe(
      "This ban has already ended.",
    );
    expect(clearBanErrorCopy(new ApiError(403, "x"))).toBe("Your role can't clear bans.");
    expect(clearBanErrorCopy(new Error("x"))).toBe("Couldn't clear the ban. Please try again.");
  });
});
