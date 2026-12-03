/**
 * Pending-preselected-service stash (SVC-502).
 *
 * The deep-link handoff for the marketing site's service-detail CTA: a user
 * taps "Book this service" on a service page, lands on `/download?service=<slug>`,
 * installs the app, and we need to carry the slug across the install-then-open
 * gap so the AuthFlow → home surface pre-selects that service in the cart.
 *
 * Two surfaces write/read this store:
 *
 *  - `/download` STASHES on mount (the query param is the only shape marketing
 *    can emit without a Branch.io / deferred-deeplink dependency, SVC-503 epic
 *    scope).
 *  - The home surface (post-AuthFlow) CONSUMES on mount: it resolves the slug
 *    against the live services catalogue and hands the full `Service` to
 *    `cart.add()`. On consume the stash is cleared, consumed or not — a slug
 *    that resolves to nothing is a no-op, not a permanent retry loop.
 *
 * ## Why a short TTL
 *
 * A pending slug that survives a week stops being "I was about to book this"
 * and starts being a surprise. 2 hours fits "I tapped the CTA on my phone's
 * browser, installed the APK, opened the app" with margin; past that, the
 * user's intent is stale and we drop the pre-selection silently.
 */

const STORAGE_KEY = "pendingPreselectedService";

/**
 * 2 hours in ms. A pending slug older than this is dropped on read. The
 * window is calibrated for the Android sideload flow (download APK → install
 * → first open), which on a slow phone can take ~10 minutes; 2h is generous
 * enough that even a "get interrupted, come back later" still catches the
 * handoff, without being so long that a user who forgot about the CTA is
 * ambushed by it.
 */
export const PENDING_TTL_MS = 2 * 60 * 60 * 1000;

interface PendingEntry {
  slug: string;
  ts: number;
}

/**
 * Normalise a service name to the kebab-case slug the marketing CTA emits.
 *
 * The backend's `Service` schema has no explicit `slug` column (see
 * `src/lib/mock-data.ts`), so the slug is derived identically on both sides:
 * lowercase, non-alphanumeric → hyphen, collapse runs, trim. Keep this in
 * sync with the marketing site's own slugify or the preselection will miss.
 */
export function slugifyServiceName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Validate a slug from the URL. Rejects anything that doesn't look like
 * kebab-case alphanumerics — a surprising `../etc/passwd` or a 10KB blob
 * buys the caller nothing except a localStorage quota error.
 */
export function isValidSlug(raw: string): boolean {
  return /^[a-z0-9]+(-[a-z0-9]+)*$/.test(raw) && raw.length <= 128;
}

/**
 * Stash a pending preselection. Overwrites any existing entry — a user who
 * taps two different CTAs should see the latest one honoured, not the first.
 * SSR-safe: returns without writing when `window` is undefined.
 */
export function stashPendingPreselection(slug: string): void {
  if (typeof window === "undefined") return;
  if (!isValidSlug(slug)) return;
  const entry: PendingEntry = { slug, ts: Date.now() };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entry));
  } catch {
    // Private mode / quota — nothing persists, which is fine. The direct
    // in-session path (user clicks CTA, lands on the app without an install
    // gap) still works through the URL query param.
  }
}

/**
 * Read the pending preselection, if any. TTL-expired entries are treated as
 * absent AND cleared in the same read — a stale entry has done its job (none)
 * and shouldn't sit around waiting to confuse a future session.
 */
export function readPendingPreselection(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const entry = JSON.parse(raw) as Partial<PendingEntry>;
    if (
      !entry ||
      typeof entry.slug !== "string" ||
      typeof entry.ts !== "number" ||
      !isValidSlug(entry.slug)
    ) {
      window.localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    if (Date.now() - entry.ts > PENDING_TTL_MS) {
      window.localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return entry.slug;
  } catch {
    // Corrupt JSON — scrap it and move on.
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* noop */
    }
    return null;
  }
}

/**
 * Clear the pending preselection. Called post-consume regardless of whether
 * the slug actually resolved — a bogus slug consumed once shouldn't re-fire
 * on the next mount.
 */
export function clearPendingPreselection(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* noop */
  }
}
