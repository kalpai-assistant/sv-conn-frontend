/**
 * The service request review queue (SVC-440) and its two rejects (SVC-442). The
 * contract is the "Service requests" section of the backend's ADMIN.md. Approve is
 * SVC-441 and isn't wired yet.
 */
import { ApiError } from "@/lib/api";
import type { AdminRole } from "@/lib/auth";
import { unitLabel } from "@/lib/catalog";
import { formatRupees } from "@/lib/money";

export const SR_PAGE_SIZE = 50;

/** A similar pending request whose match, as shown, is above this percent gets the ⚠. */
export const LIKELY_DUPLICATE_PERCENT = 75;

export type ServiceRequestStatus =
  "PENDING" | "APPROVED" | "REJECTED_WITH_REASON" | "REJECTED_WITH_RECOMMENDATION";

export interface ServiceRequestRow {
  id: string;
  status: ServiceRequestStatus;
  proposed_name: string;
  category_id: string;
  category_name: string;
  sp_user_id: string;
  sp_display_name: string;
  created_at: string;
}

export interface SimilarService {
  service_id: string;
  service_name: string;
  category_name: string;
  /** 0..1 */
  score: number;
  /** Rupees. */
  base_price: number;
  price_unit: string;
}

export interface SimilarPendingRequest {
  request_id: string;
  proposed_name: string;
  category_name: string;
  /** 0..1 */
  score: number;
  sp_display_name: string;
}

export interface ServiceRequestDetail {
  id: string;
  status: ServiceRequestStatus;
  proposed_name: string;
  proposed_description: string;
  /** Rupees. */
  proposed_price: number;
  proposed_price_unit: string;
  category_id: string;
  category_name: string;
  created_at: string;
  sp: {
    user_id: string;
    display_name: string;
    business_name: string | null;
    name: string | null;
    phone: string;
  };
  rejection_reason: string | null;
  recommended_service_id: string | null;
  recommended_service_name: string | null;
  created_service_id: string | null;
  created_service_name: string | null;
  resolved_at: string | null;
  /** Empty for a resolved request: only a pending one is compared. */
  similar_services: SimilarService[];
  similar_pending: SimilarPendingRequest[];
}

export type ServiceRequestTab = "pending" | "approved" | "rejected" | "all";
export type ServiceRequestSort = "newest" | "sp" | "category";

/** The filters, in display order. Each value is also the backend's `status`. */
export const SR_TABS: { value: ServiceRequestTab; label: string }[] = [
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "all", label: "All" },
];

export const SR_SORTS: { value: ServiceRequestSort; label: string }[] = [
  { value: "newest", label: "Newest" },
  { value: "sp", label: "Service provider" },
  { value: "category", label: "Category" },
];

export const SR_TAB_COPY: Record<
  ServiceRequestTab,
  { subhead: string; emptyHead: string; emptyBody: string }
> = {
  pending: {
    subhead: "New services SPs have proposed. Select a row to compare it with the catalog.",
    emptyHead: "No pending requests.",
    emptyBody: "All caught up. New service requests from SPs will appear here.",
  },
  approved: {
    subhead: "Requests that became catalog services.",
    emptyHead: "No approved requests yet.",
    emptyBody: "Approved requests will appear here for reference.",
  },
  rejected: {
    subhead: "Requests rejected with a reason or pointed at an existing service.",
    emptyHead: "No rejected requests yet.",
    emptyBody: "Rejected requests will appear here for reference.",
  },
  all: {
    subhead: "Every service request, whatever its status.",
    emptyHead: "No service requests yet.",
    emptyBody: "Service requests from SPs will appear here.",
  },
};

export interface ServiceRequestSearch {
  tab?: Exclude<ServiceRequestTab, "pending">;
  sort?: Exclude<ServiceRequestSort, "newest">;
  page?: number;
}

/**
 * Reads the URL. A bad value is set to undefined, not left out: the router merges
 * the raw search over this result, so a missing key would keep the bad value.
 * Pending, newest and page 1 are the defaults, so they stay out of the URL too.
 */
export function validateServiceRequestSearch(raw: Record<string, unknown>): ServiceRequestSearch {
  const tab = SR_TABS.find((known) => known.value === raw.tab)?.value;
  const sort = SR_SORTS.find((known) => known.value === raw.sort)?.value;
  const page = raw.page;
  return {
    tab: tab === "pending" ? undefined : tab,
    sort: sort === "newest" ? undefined : sort,
    page: typeof page === "number" && Number.isSafeInteger(page) && page > 1 ? page : undefined,
  };
}

export function serviceRequestsPath(
  tab: ServiceRequestTab,
  sort: ServiceRequestSort,
  page: number,
): string {
  const params = new URLSearchParams({
    status: tab,
    sort,
    page: String(page),
    per_page: String(SR_PAGE_SIZE),
  });
  return `/admin/service-requests?${params}`;
}

export function serviceRequestPath(id: string): string {
  return `/admin/service-requests/${encodeURIComponent(id)}`;
}

/** The sidebar badge: requests waiting for a decision. */
export const SERVICE_REQUESTS_PENDING_COUNT_PATH = "/admin/service-requests/count?status=pending";

/** Support reads the queue but can't act on it. */
export function canReviewServiceRequests(role: AdminRole): boolean {
  return role === "admin" || role === "ops";
}

/**
 * The score as a whole percent. The text and the ⚠ both read this one number, so a
 * "75% match" never carries the ⚠ and a "76% match" always does.
 */
export function matchPercent(score: number): number {
  return Math.round(score * 100);
}

/** "58% match". */
export function formatMatch(score: number): string {
  return `${matchPercent(score)}% match`;
}

/** Whether a similar pending request looks like the same proposal. */
export function isLikelyDuplicate(score: number): boolean {
  return matchPercent(score) > LIKELY_DUPLICATE_PERCENT;
}

/** "₹299 per visit". */
export function formatPriceWithUnit(rupees: number, unit: string): string {
  return `${formatRupees(rupees)} ${unitLabel(unit).toLowerCase()}`;
}

export function serviceRequestStatusLabel(status: ServiceRequestStatus): string {
  switch (status) {
    case "PENDING":
      return "Pending";
    case "APPROVED":
      return "Approved";
    case "REJECTED_WITH_REASON":
      return "Rejected";
    case "REJECTED_WITH_RECOMMENDATION":
      return "Rejected, existing service recommended";
  }
}

// -- SVC-442: the two rejects and the recommend picker --------------------------

export function serviceRequestRejectPath(id: string): string {
  return `${serviceRequestPath(id)}/reject`;
}

export function serviceRequestRecommendPath(id: string): string {
  return `${serviceRequestPath(id)}/reject-with-recommendation`;
}

/** The backend's rule too: trimmed, 1..500. The SP sees it (SVC-439). */
export const SR_REASON_MAX = 500;

export function checkServiceRequestReason(
  text: string,
): { ok: true; reason: string } | { ok: false; error: string } {
  const reason = text.trim();
  if (reason.length === 0) {
    return { ok: false, error: "Enter a reason. The SP will see it." };
  }
  if (reason.length > SR_REASON_MAX) {
    return { ok: false, error: `Keep the reason to ${SR_REASON_MAX} characters.` };
  }
  return { ok: true, reason };
}

/** One row of the picker's catalog search. */
export interface ServiceSearchHit {
  service_id: string;
  service_name: string;
  category_name: string;
  /** Rupees. */
  base_price: number;
  price_unit: string;
}

/** The backend returns [] under this many characters, so the picker doesn't ask. */
export const SERVICE_SEARCH_MIN_CHARS = 2;
/** The backend refuses longer queries with a 422. */
export const SERVICE_SEARCH_MAX_CHARS = 100;
/** When the picker opens, it lists this many of the detail's similar services. */
export const PICKER_SUGGESTIONS = 3;

/** Whether the typed text is long enough to search, rather than show the suggestions. */
export function pickerSearches(q: string): boolean {
  return q.trim().length >= SERVICE_SEARCH_MIN_CHARS;
}

/** The search call for a typed query, or null while the picker shows its suggestions. */
export function serviceSearchPath(q: string): string | null {
  if (!pickerSearches(q)) {
    return null;
  }
  const params = new URLSearchParams({ q: q.trim(), limit: "20" });
  return `/admin/service-requests/service-search?${params}`;
}

/**
 * What the picker lists: the top similar services from the detail until the admin
 * has typed enough to search, then the search results. Similar services and search
 * hits share every field the picker shows.
 */
export function pickerRows(
  q: string,
  similar: SimilarService[],
  results: ServiceSearchHit[],
): ServiceSearchHit[] {
  if (pickerSearches(q)) {
    return results;
  }
  return similar.slice(0, PICKER_SUGGESTIONS).map((hit) => ({
    service_id: hit.service_id,
    service_name: hit.service_name,
    category_name: hit.category_name,
    base_price: hit.base_price,
    price_unit: hit.price_unit,
  }));
}

/** Copy for a refused reject, by the backend's code. */
export function rejectErrorCopy(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === "SERVICE_REQUEST_NOT_PENDING") {
      return "Someone else already resolved this request. The screen has been updated.";
    }
    if (error.code === "SERVICE_REQUEST_NOT_FOUND") {
      return "This request no longer exists. The screen has been updated.";
    }
    if (error.code === "RECOMMENDED_SERVICE_INVALID") {
      return "That service is no longer available. Pick another.";
    }
    if (error.status === 403) {
      return "Your role can't reject service requests.";
    }
  }
  return "Couldn't save this. Please try again.";
}

/** A refusal that means the screen is out of date, so the queue and badge refetch. */
export function isStaleRequestError(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.code === "SERVICE_REQUEST_NOT_PENDING" ||
      error.code === "SERVICE_REQUEST_NOT_FOUND" ||
      error.status === 403)
  );
}
