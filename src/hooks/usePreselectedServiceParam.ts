/**
 * `?service=<slug>` deep-link receiver (SVC-502).
 *
 * The marketing site's service-detail page emits `/download?service=<slug>`
 * CTAs. Two surfaces of the app build consume that:
 *
 *  - `usePreselectedServiceStash()` runs on `/download` mount. It reads the
 *    query param, stashes it in localStorage with a short TTL, and clears
 *    the URL so a refresh or a shared-link paste doesn't re-fire. Public
 *    route; no auth needed. Covers the install-then-open gap: the APK
 *    download is a hop that drops in-memory state but not localStorage.
 *
 *  - `usePreselectedServiceConsume()` runs on the home surface once the
 *    services catalogue + cart are ready. It reads the stash (or a direct
 *    in-session `?service=` on the current URL), resolves the slug against
 *    the catalogue, and hands the full `Service` to `cart.add()`. Clears
 *    the stash afterwards — a bogus slug consumed once shouldn't haunt the
 *    next mount.
 *
 * Only exported as two hooks rather than one because the surfaces have
 * different dependencies: `/download` is public and cannot touch
 * `useCart()` (CartProvider is inside AppGate in __root.tsx, but the cart
 * context is still available; the point is /download has no services query
 * to consume against — it runs before login). Home can touch both. Keeping
 * them separate avoids a hook that silently no-ops its primary job.
 */
import { useEffect, useRef } from "react";
import { useCart } from "@/lib/cart-context";
import { useServices } from "@/hooks/useApi";
import {
  clearPendingPreselection,
  isValidSlug,
  readPendingPreselection,
  slugifyServiceName,
  stashPendingPreselection,
} from "@/lib/preselected-service";

/**
 * The query key the marketing CTA appends. Centralised so both the stash
 * and the consume paths agree, and so a future rename is a one-liner.
 */
const QUERY_KEY = "service";

/**
 * Read `?service=<slug>` from the current URL and, if valid, stash it for
 * later consumption. Clears the param from the URL via `history.replaceState`
 * so a refresh of `/download` doesn't re-fire the handoff.
 *
 * Idempotent per mount: a `useRef` gate keeps React 18's StrictMode double-
 * mount from reading the param, clearing it, and then reading `null` on the
 * second pass. Not strictly needed in production, but tests mount under
 * StrictMode and this matches the production shape.
 */
export function usePreselectedServiceStash(): void {
  const ranRef = useRef(false);
  useEffect(() => {
    if (ranRef.current) return;
    ranRef.current = true;

    if (typeof window === "undefined") return;

    const url = new URL(window.location.href);
    const raw = url.searchParams.get(QUERY_KEY);
    if (!raw) return;

    if (isValidSlug(raw)) {
      stashPendingPreselection(raw);
      if (import.meta.env.DEV) {
        // Dev-only crumb so a QA session can see the handoff landed. Gated
        // on DEV so the production bundle emits no console noise.
        // eslint-disable-next-line no-console
        console.info(`[preselected-service] stashed slug=${raw}`);
      }
    }

    // Strip the param either way (invalid slugs are not worth preserving
    // in the URL). Preserves every other search param — a future `utm_*`
    // or `ref=` appended by a different pipeline must survive.
    url.searchParams.delete(QUERY_KEY);
    const nextUrl = url.pathname + (url.search ? url.search : "") + url.hash;
    window.history.replaceState(window.history.state, "", nextUrl);
  }, []);
}

/**
 * On home-surface mount, resolve any pending preselection against the
 * services catalogue and add it to the cart. Reads from two sources in
 * priority order:
 *
 *   1. `?service=<slug>` on the current URL — the in-session, no-install-gap
 *      case where the user clicked a CTA that ended up on the app surface
 *      directly (a share link, an in-app webview, etc.).
 *   2. The localStorage stash — the install-then-open case.
 *
 * The URL param wins because it is the more current signal: if someone has
 * both a stale stash and a fresh URL, the URL is what they just clicked.
 *
 * Waits for `useServices()` to resolve before giving up on a slug — the
 * catalogue is network-fed and may not be ready on first render. A missing
 * slug after the catalogue has loaded is a bogus deep-link and the stash
 * is cleared to prevent re-fire.
 */
export function usePreselectedServiceConsume(): void {
  const { add } = useCart();
  const { data: services, isPending } = useServices();
  const consumedRef = useRef(false);

  useEffect(() => {
    if (consumedRef.current) return;
    if (typeof window === "undefined") return;

    // Priority 1: URL param on the home surface itself.
    let slug: string | null = null;
    let fromUrl = false;
    try {
      const url = new URL(window.location.href);
      const raw = url.searchParams.get(QUERY_KEY);
      if (raw && isValidSlug(raw)) {
        slug = raw;
        fromUrl = true;
      }
    } catch {
      /* malformed href, skip */
    }

    // Priority 2: localStorage stash.
    if (!slug) {
      slug = readPendingPreselection();
    }

    if (!slug) return;

    // Hold until the catalogue resolves — otherwise a cold load would see
    // `services === undefined`, decide "no match", and clear the stash
    // before the catalogue had a chance to answer.
    if (isPending || !services) return;

    consumedRef.current = true;

    const match = services.find((s) => slugifyServiceName(s.name) === slug);
    if (match) {
      add(match, 1);
      if (import.meta.env.DEV) {
        // eslint-disable-next-line no-console
        console.info(`[preselected-service] consumed slug=${slug} serviceId=${match.id}`);
      }
    } else if (import.meta.env.DEV) {
      // eslint-disable-next-line no-console
      console.info(`[preselected-service] no catalogue match for slug=${slug}`);
    }

    // Clear both sources regardless of match — consumed-once semantics.
    clearPendingPreselection();
    if (fromUrl) {
      try {
        const url = new URL(window.location.href);
        url.searchParams.delete(QUERY_KEY);
        const nextUrl = url.pathname + (url.search ? url.search : "") + url.hash;
        window.history.replaceState(window.history.state, "", nextUrl);
      } catch {
        /* noop */
      }
    }
  }, [services, isPending, add]);
}
