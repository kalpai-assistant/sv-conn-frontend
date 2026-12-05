/**
 * The SP's "Request a new service" flow (SVC-438): which categories can take a
 * request, client-side field checks, and what each submit error means.
 *
 * Pure, so the rules are unit-tested without rendering the screen.
 */
import { ApiError } from "@/lib/api";
import { formatDate } from "@/i18n/format";
import type { AppLanguage } from "@/i18n/languages";
import type { API_SimilarityHit } from "@/hooks/useApi";

export const PRICE_UNITS = ["PER_VISIT", "PER_SQFT", "PER_HOUR", "PER_ITEM"] as const;
export type PriceUnit = (typeof PRICE_UNITS)[number];

// The backend's limits (ServiceRequestCreate), checked here first because
// apiFetch drops FastAPI's own 422 body, which names the field only in an array.
export const NAME_MAX = 200;
export const DESCRIPTION_MAX = 2000;
export const PRICE_MAX = 99_999_999.99;

/** How many suggestions the form shows. The backend sends up to 5. */
export const SUGGESTIONS_SHOWN = 3;

interface CategoryLike {
  id: string;
  name: string;
  parentId: string | null;
  sortOrder: number;
}

export interface LeafGroup {
  tile: { id: string; name: string };
  leaves: { id: string; name: string }[];
}

/**
 * Categories a request can go in, grouped under their tile. A service can only
 * live in a category with no sub-categories (SVC-441 creates it there), so:
 * an L2 under its L1, and an L1 with no L2s as its own group.
 *
 * `/categories` lists active categories only. An L2 whose tile is inactive has
 * no group to go in and is left out. An L1 whose L2s are all inactive looks
 * like a leaf here, but the server refuses it (any child counts); the form
 * shows that 422 under the category.
 */
export function leafCategoryGroups(categories: readonly CategoryLike[]): LeafGroup[] {
  const bySort = [...categories].sort((a, b) => a.sortOrder - b.sortOrder);
  const parents = new Set(bySort.flatMap((c) => (c.parentId ? [c.parentId] : [])));
  const groups: LeafGroup[] = [];
  for (const tile of bySort) {
    if (tile.parentId !== null) continue;
    const leaves = parents.has(tile.id)
      ? bySort.filter((c) => c.parentId === tile.id && !parents.has(c.id))
      : [tile];
    if (leaves.length > 0) {
      groups.push({
        tile: { id: tile.id, name: tile.name },
        leaves: leaves.map((c) => ({ id: c.id, name: c.name })),
      });
    }
  }
  return groups;
}

export type DetailsField = "name" | "description";
export type PriceField = "price" | "unit";

export function detailsErrors(
  name: string,
  description: string,
): Partial<Record<DetailsField, "required" | "tooLong">> {
  const errors: Partial<Record<DetailsField, "required" | "tooLong">> = {};
  if (!name.trim()) errors.name = "required";
  else if (name.trim().length > NAME_MAX) errors.name = "tooLong";
  if (!description.trim()) errors.description = "required";
  else if (description.trim().length > DESCRIPTION_MAX) errors.description = "tooLong";
  return errors;
}

/** A price the backend accepts: > 0, at most 2 decimals, under 10 digits. */
export function parsePrice(raw: string): number | null {
  const text = raw.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  const value = Number(text);
  return value > 0 && value <= PRICE_MAX ? value : null;
}

export type SubmitFailure =
  | { kind: "banned"; bannedUntil: string | null }
  | { kind: "quota" }
  | { kind: "rateLimited" }
  | { kind: "category" }
  | { kind: "invalid" }
  | { kind: "duplicate"; hits: API_SimilarityHit[] }
  | { kind: "other" };

/** What a submit error means for the form. Two 429s share a status: the
 *  quota carries `REQUEST_QUOTA_EXCEEDED`, the rate limiter no code at all. */
export function classifySubmitError(err: unknown): SubmitFailure {
  if (!(err instanceof ApiError)) return { kind: "other" };
  if (err.status === 423 && err.code === "SP_REQUEST_BANNED") {
    const until = err.details?.banned_until;
    return { kind: "banned", bannedUntil: typeof until === "string" ? until : null };
  }
  if (err.status === 429) {
    return err.code === "REQUEST_QUOTA_EXCEEDED" ? { kind: "quota" } : { kind: "rateLimited" };
  }
  if (err.status === 422) {
    return err.code === "SERVICE_REQUEST_INVALID" && err.details?.field === "proposed_category_id"
      ? { kind: "category" }
      : { kind: "invalid" };
  }
  if (err.status === 409 && err.code === "SERVICE_REQUEST_LIKELY_DUPLICATE") {
    const hits = err.details?.hits;
    return { kind: "duplicate", hits: Array.isArray(hits) ? (hits as API_SimilarityHit[]) : [] };
  }
  return { kind: "other" };
}

/** The form's state from the summary: 3–4 pending warn, 5 stops submit, a
 *  ban disables everything. 0–2 say nothing. */
export type QuotaState =
  | { kind: "ok" }
  | { kind: "approaching"; pending: number; left: number }
  | { kind: "full"; max: number }
  | { kind: "banned"; bannedUntil: string };

export function quotaState(
  summary: { pending_count: number; max_pending: number; banned_until?: string | null } | undefined,
): QuotaState {
  if (!summary) return { kind: "ok" };
  if (summary.banned_until) return { kind: "banned", bannedUntil: summary.banned_until };
  const left = summary.max_pending - summary.pending_count;
  if (left <= 0) return { kind: "full", max: summary.max_pending };
  if (summary.pending_count >= 3)
    return { kind: "approaching", pending: summary.pending_count, left };
  return { kind: "ok" };
}

/** The ban's end as the form shows it, e.g. "12 Dec 2026". One place, so the
 *  screen and its tests agree whatever the runtime's locale data. */
export function formatBanDate(iso: string, lang: AppLanguage = "en"): string {
  return formatDate(iso, { day: "numeric", month: "short", year: "numeric" }, lang);
}

/**
 * The flow's answers, kept while the SP leaves the screen and comes back (e.g.
 * "Use this instead" → Prices → Back). Per user, so another SP signing in on
 * the same phone never sees them; session-scoped, so a cold start begins
 * empty. Cleared once a request is sent, so Back can never resubmit it.
 */
export interface RequestDraft {
  categoryId: string | null;
  name: string;
  description: string;
  price: string;
  unit: PriceUnit;
}

const DRAFT_KEY_PREFIX = "requestService.draft.";

function draftKey(userId: string | undefined): string | null {
  return userId ? `${DRAFT_KEY_PREFIX}${userId}` : null;
}

export function isEmptyDraft(d: RequestDraft): boolean {
  return d.categoryId === null && !d.name && !d.description && !d.price;
}

export function readRequestDraft(userId: string | undefined): RequestDraft | null {
  const key = draftKey(userId);
  if (!key || typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;
    const d = JSON.parse(raw) as Partial<RequestDraft>;
    // Anything malformed (an older shape, a hand edit) is dropped, not trusted.
    if (
      (d.categoryId !== null && typeof d.categoryId !== "string") ||
      typeof d.name !== "string" ||
      typeof d.description !== "string" ||
      typeof d.price !== "string" ||
      !PRICE_UNITS.includes(d.unit as PriceUnit)
    ) {
      return null;
    }
    return d as RequestDraft;
  } catch {
    return null;
  }
}

export function writeRequestDraft(userId: string | undefined, draft: RequestDraft): void {
  const key = draftKey(userId);
  if (!key || typeof window === "undefined") return;
  try {
    if (isEmptyDraft(draft)) window.sessionStorage.removeItem(key);
    else window.sessionStorage.setItem(key, JSON.stringify(draft));
  } catch {
    // Private mode / quota: the answers just don't survive leaving the screen.
  }
}

export function clearRequestDraft(userId: string | undefined): void {
  const key = draftKey(userId);
  if (!key || typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // Nothing to do.
  }
}
