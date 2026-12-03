/**
 * Marketing analytics (SVC-500).
 *
 * Thin wrapper around `window.cfBeacon` so UI code doesn't have to know
 * which analytics vendor it's feeding. The call sites fire events with a
 * stable name + property shape; the sink is swappable without touching
 * UI.
 *
 * NO-OP SAFETY
 * The helper no-ops in four cases, and a crash in the sink is swallowed:
 *   - dev builds where the beacon script isn't loaded,
 *   - production where the beacon POST was blocked (ad-blockers, EU
 *     privacy extensions, CF outage),
 *   - any environment where the beacon hasn't attached a `cfBeacon`
 *     function yet (loads defer, so the first few clicks after a cold
 *     load may land here),
 *   - server-side rendering if we ever add it.
 *
 * Analytics must never block interaction and must never surface an error
 * to the user. A thrown exception inside a click handler would look
 * exactly like a broken button.
 *
 * SINK CHOICE
 * Cloudflare Web Analytics' beacon script attaches handlers to
 * `window.__cfBeacon` as configuration, and the free tier captures only
 * pageviews today. If CF rolls out a documented `cfBeacon` global for
 * custom events, these calls pick it up automatically. Until then the
 * calls land as no-ops in prod — but the *instrumentation* is in place,
 * so swapping to Plausible, PostHog or a self-hosted collector is a
 * one-file change rather than a repo-wide hunt.
 */

export type EventName =
  | "download_cta_click"
  | "faq_expand"
  | "blog_post_click"
  | "theme_toggle"
  | "carousel_interact"
  // SVC-498 locality landing pages
  | "locality_card_click"
  | "locality_service_click"
  | "locality_download_click"
  // SVC-502 service-detail events. Property keys documented at each call
  // site; shape is deliberately loose (`EventProps` below) so a new prop
  // on an existing event doesn't need a type change here.
  | "service_index_click"
  | "service_cta_click"
  | "service_locality_click"
  | "services_grid_card_click";

type EventProps = Record<string, string | number | boolean | null | undefined>;

declare global {
  interface Window {
    cfBeacon?: (name: string, props?: EventProps) => void;
  }
}

export function trackEvent(name: EventName, props?: EventProps): void {
  if (typeof window === "undefined") return;
  try {
    const fn = window.cfBeacon;
    if (typeof fn === "function") {
      fn(name, props);
      return;
    }
    if (import.meta.env.DEV) {
      console.debug("[analytics]", name, props ?? {});
    }
  } catch {
    // Swallow — analytics failures must never reach the user.
  }
}
