/**
 * The service request review queue (SVC-440), its two rejects (SVC-442) and
 * approve (SVC-441). The contract is the "Service requests" section of the
 * backend's ADMIN.md.
 */
import { ApiError } from "@/lib/api";
import type { AdminRole } from "@/lib/auth";
import {
  PRICE_UNITS,
  catalogErrorMessage,
  serviceCategoryGroups,
  unitLabel,
  validateServiceForm,
  type CatalogCategoryNode,
  type CategoryOption,
  type Check,
  type FormErrors,
  type PriceUnit,
  type ServiceField,
} from "@/lib/catalog";
import { parsePct, splitAtPct, type Split } from "@/lib/catalog-variants";
import { formatRupees } from "@/lib/money";
import { parseMoney } from "@/lib/number-input";

export const SR_PAGE_SIZE = 50;

/** A similar pending request whose match, as shown, is above this percent gets the ⚠. */
export const LIKELY_DUPLICATE_PERCENT = 75;

/** SVC-508: an SP's active service request ban (not cleared, not expired). */
export interface SpActiveBan {
  banned_until: string;
  reason: string;
}

export type ServiceRequestStatus =
  "PENDING" | "APPROVED" | "REJECTED_WITH_REASON" | "REJECTED_WITH_RECOMMENDATION";

export interface ServiceRequestRow {
  id: string;
  status: ServiceRequestStatus;
  proposed_name: string;
  category_id: string;
  category_name: string;
  /** SVC-508: the created service's category; null unless APPROVED. */
  created_service_category_name: string | null;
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
    /** SVC-441: approve adds the service whatever this is; bookings need "verified". */
    kyc_status: string;
    /** False when the account is deactivated or deleted: approve adds nothing to them. */
    is_active: boolean;
    /** SVC-508: their active service request ban, or null. */
    active_ban: SpActiveBan | null;
  };
  rejection_reason: string | null;
  recommended_service_id: string | null;
  recommended_service_name: string | null;
  created_service_id: string | null;
  created_service_name: string | null;
  /** SVC-508: the created service's category (the admin may have moved it); null unless APPROVED. */
  created_service_category_id: string | null;
  created_service_category_name: string | null;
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

/** The copy for a refusal that means the request moved under the screen, or null. */
function staleCopy(error: ApiError): string | null {
  if (error.code === "SERVICE_REQUEST_NOT_PENDING") {
    return "Someone else already resolved this request. The screen has been updated.";
  }
  if (error.code === "SERVICE_REQUEST_NOT_FOUND") {
    return "This request no longer exists. The screen has been updated.";
  }
  return null;
}

/** Copy for a refused reject, by the backend's code. */
export function rejectErrorCopy(error: unknown): string {
  if (error instanceof ApiError) {
    const stale = staleCopy(error);
    if (stale) {
      return stale;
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

// -- SVC-441: approve -------------------------------------------------------------

export function serviceRequestApprovePath(id: string): string {
  return `${serviceRequestPath(id)}/approve`;
}

/** The dialog's starting commission %. The admin can change it before approving. */
export const APPROVE_DEFAULT_PCT = "30";
/** The SP doesn't propose a duration, so the dialog starts at an hour. */
export const APPROVE_DEFAULT_DURATION = "60";

/** The approve dialog's inputs, as typed. */
export interface ApproveForm {
  name: string;
  category_id: string;
  description: string;
  price_unit: PriceUnit;
  base_price: string;
  /** Only for PER_SQFT / PER_HOUR; ignored for the other units. */
  min_qty: string;
  duration_minutes: string;
  commission_pct: string;
}

export type ApproveField = keyof ApproveForm;
/** In the dialog's order: the first field with an error takes focus. */
export const APPROVE_FIELDS: ApproveField[] = [
  "name",
  "category_id",
  "description",
  "price_unit",
  "base_price",
  "min_qty",
  "duration_minutes",
  "commission_pct",
];

/**
 * The POST body. The backend refuses any other key (extra="forbid"): no
 * is_active, icon_key or is_sensitive.
 */
export interface ApproveBody {
  name: string;
  description: string | null;
  category_id: string;
  price_unit: PriceUnit;
  base_price: number;
  duration_minutes: number;
  min_qty: number | null;
  commission_pct: number;
}

/**
 * The categories an approved service can go in: active ones that hold services,
 * grouped by L1. An approved service is active, and the backend refuses an
 * inactive category or one with sub-categories, so neither is offered.
 */
export function approveCategoryGroups(
  categories: CatalogCategoryNode[],
): { label: string; options: CategoryOption[] }[] {
  return serviceCategoryGroups(categories)
    .map((group) => ({ ...group, options: group.options.filter((option) => option.isActive) }))
    .filter((group) => group.options.length > 0);
}

/** 299 → "299", 299.5 → "299.5". */
const money = (value: number) => String(Number(value.toFixed(2)));

/**
 * The dialog's starting values: the SP's proposal, an hour, 30%. The proposed
 * category is kept only if a service can go in it; otherwise the admin picks one.
 */
export function approveFormFrom(
  detail: ServiceRequestDetail,
  categories: CatalogCategoryNode[],
): ApproveForm {
  const offered = approveCategoryGroups(categories).some((group) =>
    group.options.some((option) => option.id === detail.category_id),
  );
  return {
    name: detail.proposed_name,
    category_id: offered ? detail.category_id : "",
    description: detail.proposed_description,
    price_unit: (PRICE_UNITS as readonly string[]).includes(detail.proposed_price_unit)
      ? (detail.proposed_price_unit as PriceUnit)
      : "PER_VISIT",
    base_price: money(detail.proposed_price),
    min_qty: "",
    duration_minutes: APPROVE_DEFAULT_DURATION,
    commission_pct: APPROVE_DEFAULT_PCT,
  };
}

/**
 * The catalog's own service rules (validateServiceForm, as for a new active
 * service), plus the variant editor's percent rule.
 */
export function validateApproveForm(
  form: ApproveForm,
  categories: CatalogCategoryNode[],
): Check<ApproveBody, ApproveField> {
  const { commission_pct: pctText, ...service } = form;
  const checked = validateServiceForm(
    { ...service, icon_key: null, is_active: true },
    { categories },
  );
  const errors: FormErrors<ApproveField> = {};
  if (!checked.ok) {
    for (const field of APPROVE_FIELDS) {
      const error = checked.errors[field as ServiceField];
      if (error) errors[field] = error;
    }
  }
  const pct = parsePct(pctText);
  if (!pct.ok) errors.commission_pct = pct.error;

  if (!checked.ok || !pct.ok) return { ok: false, errors };
  const values = checked.values;
  return {
    ok: true,
    values: {
      name: values.name,
      description: values.description,
      category_id: values.category_id,
      price_unit: values.price_unit,
      base_price: values.base_price,
      duration_minutes: values.duration_minutes,
      min_qty: values.min_qty,
      commission_pct: pct.value,
    },
  };
}

/** What the Standard option will store, as typed, or null while price or % doesn't parse. */
export function approvePreview(form: ApproveForm): Split | null {
  const price = parseMoney(form.base_price);
  if (!price.ok || price.value === null || price.value <= 0) return null;
  const pct = parsePct(form.commission_pct);
  return pct.ok ? splitAtPct(price.value, pct.value) : null;
}

/** Copy for a refused approve. A catalog refusal reads as the catalog form's would. */
export function approveErrorCopy(error: unknown): string {
  if (error instanceof ApiError) {
    const stale = staleCopy(error);
    if (stale) return stale;
    if (error.status === 403) return "Your role can't approve service requests.";
  }
  return catalogErrorMessage(error);
}

// -- SVC-508: proposed vs final category, and clearing a ban -----------------------

/**
 * The final category on an approved list row, only when it differs from the
 * proposed one (rows stay short). Null otherwise. The detail always shows both.
 */
export function finalCategoryIfMoved(row: ServiceRequestRow): string | null {
  const final = row.created_service_category_name;
  return row.status === "APPROVED" && final && final !== row.category_name ? final : null;
}

export function clearBanPath(spUserId: string): string {
  return `/admin/service-requests/sps/${encodeURIComponent(spUserId)}/clear-ban`;
}

/** Copy for a refused clear, by the backend's code. */
export function clearBanErrorCopy(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === "SP_BAN_NOT_ACTIVE") {
      return "This ban has already ended.";
    }
    if (error.code === "PROVIDER_NOT_FOUND") {
      return "This SP no longer exists.";
    }
    if (error.status === 403) {
      return "Your role can't clear bans.";
    }
  }
  return "Couldn't clear the ban. Please try again.";
}
