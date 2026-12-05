/**
 * Push-notification routing (SVC-69 / SC-69).
 *
 * Backend sends FCM pushes with `data = { event, booking_id }` on every booking
 * lifecycle event — see `backend/app/tasks/notification_tasks.py`. This module
 * turns that payload into a concrete in-app navigation.
 *
 * Two pieces:
 *
 * 1. `routeForPayload(data, role)` — a pure function: payload + viewer role ⇒
 *    target route. No side effects, safe to call anywhere, easy to unit-test.
 *
 * 2. `useNotificationRouter()` — a React hook that wires the Capacitor
 *    PushNotifications listeners and routes via TanStack Router. Foreground
 *    + background + killed-state taps all funnel through this. A web-push tap
 *    (PWA) arrives from the service worker as a URL, or as a message to an
 *    already-open tab, and is routed here too.
 *
 * Out of scope (deferred): Universal Links / App Links (web URL → app), FCM
 * token registration (that's SC-16 / junior's work).
 */
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { Capacitor } from "@capacitor/core";
import { toast } from "sonner";
import type { PluginListenerHandle } from "@capacitor/core";
import { PROVIDER_PRICING_KEY, refreshServiceRequests } from "@/hooks/useApi";
import { PRO_ME_QUERY_KEY } from "@/hooks/usePro";
import { useAuth } from "@/lib/auth-context";
import i18n from "@/i18n";
import { useLanguage } from "@/i18n/LanguageProvider";

export type NotificationEvent =
  | "new_request" // dispatch broadcast → provider should see Incoming Request Card
  | "accepted"
  | "en_route"
  | "in_progress"
  | "completed"
  | "cancelled"
  | "expired"
  // SVC-320 two-level dispatch (backend notification_tasks.py).
  | "pro_declined" // to the SP: a team Pro turned the job down, pick someone else
  | "reopened" // to the consumer: their provider dropped out, searching again
  | "no_taker_refunded" // to the consumer: nobody took a paid booking (SVC-344)
  | "assigned" // to a team Pro: the SP gave them this job
  // SVC-348: to a team Pro whose job went away, so they don't travel to it.
  | "job_cancelled" // the booking was cancelled (by the customer or an admin)
  | "unassigned" // the SP re-picked, released or gave the job back
  | "kyc_rejected" // to an SP or a team Pro: an admin rejected their documents (SVC-444)
  | "service_available" // to a consumer: a service they asked to be told about is available (SVC-484)
  | "variant_added" // to an SP: ops added an option to a service they offer, set its price (SVC-487)
  | "commission_change" // to an SP: the commission on an option they price is changing (SVC-486)
  // SVC-439: to an SP, an admin resolved their service request.
  | "service_request_approved"
  | "service_request_rejected"
  | "service_request_recommended";

/** SVC-439: the three resolution pushes; all open the SP's request tracker. */
const SERVICE_REQUEST_EVENTS: ReadonlySet<string> = new Set([
  "service_request_approved",
  "service_request_rejected",
  "service_request_recommended",
]);

/** SVC-439: each resolution push's foreground toast title (pro.json). */
const SERVICE_REQUEST_TOAST_TITLE: Record<string, string> = {
  service_request_approved: "pushToast.serviceRequestApprovedTitle",
  service_request_rejected: "pushToast.serviceRequestRejectedTitle",
  service_request_recommended: "pushToast.serviceRequestRecommendedTitle",
};

export interface NotificationPayload {
  event: NotificationEvent | string;
  booking_id?: string;
  // SVC-484 service_available: the customer's FIRST due alert, and how many
  // came due in this push. FCM data values are strings, so count is "1", "3".
  // SVC-487 variant_added: the service the new option belongs to.
  service_id?: string;
  count?: string;
  // SVC-487 variant_added: the new option itself, whose row is scrolled to.
  // SVC-486 commission_change: the option whose commission changes.
  variant_id?: string;
  // SVC-486 commission_change: the scheduled change (or its cancellation). The
  // data carries no service name or percent, so nothing shown can quote them.
  change_id?: string;
  // SVC-439 service_request_*: the request whose row the tracker scrolls to.
  service_request_id?: string;
  // Future fields land here; unknown keys are ignored.
}

export type ViewerRole = "consumer" | "provider" | "admin" | null;

// `User.role` is added by junior's SVC-82 (provider role gate) and isn't on
// `main` yet. We read it defensively so this PR can land independently — until
// SVC-82 merges, role is always `null` and `routeForPayload` short-circuits.
// Once SVC-82 lands, the field surfaces and routing activates with no further
// change here.
type UserWithMaybeRole = { role?: "consumer" | "provider" | "admin" };

/**
 * Pure mapping: notification payload + viewer role → target route.
 *
 * Returns `null` when the payload is unactionable — unknown event, missing
 * booking_id, or a role mismatch (e.g. a `new_request` push reaching a
 * consumer, which shouldn't happen but we guard anyway).
 *
 * Every route returned here must exist. This used to send providers to
 * `/provider/job/{id}`, written ahead of a route that ended up at
 * `/provider/bookings/{id}`, on the reasoning that NotFound was fine "for
 * partial rollouts". It shipped that way and every provider push tap opened a
 * 404 (found on device, SVC-321). `notifications.test.ts` now pins each target.
 */
const providerJob = (bookingId: string) => `/provider/bookings/${bookingId}`;
const proJob = (bookingId: string) => `/pro/jobs/${bookingId}`;

export function routeForPayload(data: NotificationPayload, role: ViewerRole): string | null {
  const event = data.event;
  const bookingId = data.booking_id;

  // About the person, not a booking, so it has no booking_id. The push says to
  // open the app to see why, and each of these homes shows the reason. A Pro's
  // account is consumer-role, as for "assigned" below.
  if (event === "kyc_rejected") {
    if (role === "provider") return "/provider";
    return role === "consumer" ? "/pro" : null;
  }

  // About a service, not a booking (SVC-484). One alert → that service's
  // sheet (the /service/$serviceId stub opens it over Home). Several in one
  // push ("3 services you asked about…") → Home, where the tiles now show
  // them. Only a customer asks for alerts.
  if (event === "service_available") {
    if (role !== "consumer") return null;
    const single = data.count === undefined || data.count === "1";
    return single && data.service_id ? `/service/${data.service_id}` : "/";
  }

  // A new option on a service the SP offers, with no price from them yet
  // (SVC-487). Their profile opens that service's Prices panel from the
  // `pricing` search param, on the new option's row from `variant`. Prices are
  // per SP, so never a team Pro (whose account is consumer-role); without a
  // service there is nothing to open.
  //
  // A commission change on an option the SP prices (SVC-486, scheduled,
  // applied at once, or cancelled) opens the same panel on that row, where
  // the upcoming line says what changes and when.
  if (event === "variant_added" || event === "commission_change") {
    if (role !== "provider" || !data.service_id) return null;
    const params = new URLSearchParams({ pricing: data.service_id });
    if (data.variant_id) params.set("variant", data.variant_id);
    return `/provider/profile?${params.toString()}`;
  }

  // An admin resolved the SP's service request (SVC-439). The tracker opens
  // scrolled to that row, where the reason and "Use this instead" are. Only an
  // SP proposes services; without an id the tracker opens unfocused.
  if (SERVICE_REQUEST_EVENTS.has(event)) {
    if (role !== "provider") return null;
    const id = data.service_request_id;
    return id
      ? `/provider/service-requests?${new URLSearchParams({ focus: id }).toString()}`
      : "/provider/service-requests";
  }

  if (!bookingId) return null;

  switch (event) {
    case "new_request":
      // Provider-only: open the Incoming Request Card via a search-param the
      // card watches (junior's SC-18 listens for `incomingBookingId` on
      // `/provider`). A consumer should never receive this push; if they do,
      // dropping it (return null) is safer than misrouting.
      if (role !== "provider") return null;
      return `/provider?incomingBookingId=${bookingId}`;

    case "accepted":
    case "en_route":
    case "in_progress":
    case "completed":
    case "cancelled":
    case "expired":
      // Booking lifecycle events open the booking, on the screen for the
      // viewer's role: the consumer watches /tracking/{id}, the provider works
      // the job from /provider/bookings/{id}.
      if (role === "provider") return providerJob(bookingId);
      if (role === "consumer") return `/tracking/${bookingId}`;
      return null;

    case "pro_declined":
      // The SP still holds the job, now with nobody on it. Their job screen is
      // where they act on it.
      return role === "provider" ? providerJob(bookingId) : null;

    case "reopened":
    case "no_taker_refunded":
      // Consumer-only. The booking is searching again (REQUESTED) or was
      // cancelled with a refund; /tracking renders both.
      return role === "consumer" ? `/tracking/${bookingId}` : null;

    case "assigned":
      // Goes to a team Pro, whose account is consumer-role, so the role cannot
      // pick the screen — /tracking would show them a customer's view. Their
      // job view is the Pro app's (SVC-322). If the recipient somehow is not a
      // Pro, the root gate sends them home from there. Never to a provider:
      // the backend doesn't tell an SP who picked themselves.
      return role === "consumer" ? proJob(bookingId) : null;

    case "job_cancelled":
    case "unassigned":
      // The team Pro's side of a job going away (SVC-348), so the same rule as
      // "assigned". Plain "cancelled" would send them to /tracking. Their job
      // screen shows the cancelled state, or "no longer yours" once the
      // booking answers 403.
      return role === "consumer" ? proJob(bookingId) : null;

    default:
      // Unknown event — log somewhere observable once Sentry lands (SC-46).
      return null;
  }
}

/**
 * What the Pro is told when a job goes away with the app open (SVC-348), as
 * keys under `pushToast` in pro.json. Word for word the push's own title and
 * body (backend NOTIFICATION_TEMPLATES, and its PROVIDER_PUSH_TRANSLATIONS in
 * Hindi/Marathi), so the toast and the notification never disagree. Not
 * "reassigned": a release or give-back sends the job back to searching, to
 * nobody.
 */
const PRO_JOB_GONE_TOAST: Record<string, { title: string; description: string }> = {
  job_cancelled: {
    title: "pushToast.jobCancelledTitle",
    description: "pushToast.jobCancelledBody",
  },
  unassigned: { title: "pushToast.unassignedTitle", description: "pushToast.unassignedBody" },
};

/**
 * A rejection changes what the SP's and the Pro's own profile say (SVC-444). The
 * Pro's is otherwise fresh for 60 s, so returning to the app wouldn't refetch it.
 * Invalidating refetches only what's on screen, so one call covers both people.
 */
function refreshAfterKycRejected(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: ["providerProfile"] });
  void queryClient.invalidateQueries({ queryKey: PRO_ME_QUERY_KEY });
}

/**
 * A service came available (SVC-484): the tile labels and the alert list are
 * stale. The backend has already cleared its own from-prices cache for the
 * alert's point; without this the app's 5-minute cache would still say
 * "Coming soon". Every point, since the push doesn't carry one.
 */
function refreshAfterServiceAvailable(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: ["from-prices"] });
  void queryClient.invalidateQueries({ queryKey: ["service-alerts"] });
}

/**
 * A new option was added to a service the SP offers (SVC-487). Their pricing
 * list is otherwise cached, so the Prices panel the tap opens would lack it.
 */
function refreshAfterVariantAdded(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: PROVIDER_PRICING_KEY });
}

/**
 * A commission change on an option the SP prices (SVC-486). The pricing list
 * carries upcoming_commission and the take-home, so it is refetched the same way.
 */
function refreshAfterCommissionChange(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: PROVIDER_PRICING_KEY });
}

/** The per-event refresh a push tap does before routing. */
function refreshForPushTap(data: NotificationPayload, queryClient: QueryClient): void {
  if (data.event === "kyc_rejected") refreshAfterKycRejected(queryClient);
  if (data.event === "service_available") refreshAfterServiceAvailable(queryClient);
  if (data.event === "variant_added") refreshAfterVariantAdded(queryClient);
  if (data.event === "commission_change") refreshAfterCommissionChange(queryClient);
  if (SERVICE_REQUEST_EVENTS.has(data.event)) refreshServiceRequests(queryClient);
}

/**
 * Whether a foreground-arrival notification should auto-navigate.
 *
 * `new_request` for a provider is time-critical (2-minute accept window) —
 * we open the card immediately even if the app is in the foreground. Other
 * events arriving in the foreground don't navigate — the user is presumably
 * already on the tracking screen, and yanking them is jarring.
 */
function shouldAutoRouteForeground(data: NotificationPayload, role: ViewerRole): boolean {
  return data.event === "new_request" && role === "provider";
}

/**
 * A web-push tap arrives as a URL (`/?push_event=…&push_booking_id=…`) built by
 * `public/firebase-messaging-sw.js`, which can't know the viewer's role. Keep
 * these names in step with that file.
 */
export const PUSH_EVENT_PARAM = "push_event";
export const PUSH_BOOKING_PARAM = "push_booking_id";
export const PUSH_SERVICE_PARAM = "push_service_id";
export const PUSH_COUNT_PARAM = "push_count";
export const PUSH_VARIANT_PARAM = "push_variant_id";
export const PUSH_SERVICE_REQUEST_PARAM = "push_service_request_id";

/** The push payload carried in a URL's query string, or null if none. */
export function readPushLink(search: string): NotificationPayload | null {
  const params = new URLSearchParams(search);
  const event = params.get(PUSH_EVENT_PARAM);
  if (!event) return null;
  return {
    event,
    booking_id: params.get(PUSH_BOOKING_PARAM) ?? undefined,
    service_id: params.get(PUSH_SERVICE_PARAM) ?? undefined,
    count: params.get(PUSH_COUNT_PARAM) ?? undefined,
    variant_id: params.get(PUSH_VARIANT_PARAM) ?? undefined,
    service_request_id: params.get(PUSH_SERVICE_REQUEST_PARAM) ?? undefined,
  };
}

/**
 * A web-push tap while the app is already open (SVC-363). The service worker
 * focuses the tab and posts `{ type: "push_click", url }`, `url` being the same
 * `/?push_event=…` link it opens when no tab is open. It can't navigate the tab
 * itself: the Firebase SDK registers it under its own scope, so it controls no
 * app window. Anything else posted to the page is not ours: null.
 */
export function readPushClickMessage(data: unknown): NotificationPayload | null {
  if (typeof data !== "object" || data === null) return null;
  const { type, url } = data as { type?: unknown; url?: unknown };
  if (type !== "push_click" || typeof url !== "string") return null;
  return readPushLink(new URL(url, "https://app.invalid").search);
}

/** A push tap to route: from the launch URL (replaces it) or a message (pushes). */
interface PushLink {
  payload: NotificationPayload;
  replace: boolean;
}

export function useNotificationRouter(): void {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const role: ViewerRole = (user as UserWithMaybeRole | null)?.role ?? null;
  // The foreground toasts speak the screen's language (SVC-395), read when a
  // push arrives. A ref, not a dependency: the listeners below are added once
  // per role, and re-adding them on every /pro ↔ /profile move would leave a
  // gap where a push goes unheard.
  const lang = useLanguage();
  const langRef = useRef(lang);
  useEffect(() => {
    langRef.current = lang;
  }, [lang]);

  // Web push (PWA). Read once, on the first render: that runs before any
  // child's effect, and __root's role redirects (a provider landing on "/" is
  // sent to /provider) would otherwise drop the query string first. Resolved
  // once the role is known, which is after the session restore, or after login
  // when the tap opened a signed-out app. A tap on an already-open tab arrives
  // as a service-worker message instead, and takes the same path from here.
  const [pushLink, setPushLink] = useState<PushLink | null>(() => {
    if (typeof window === "undefined") return null;
    const payload = readPushLink(window.location.search);
    return payload && { payload, replace: true };
  });
  const handledPushLink = useRef<PushLink | null>(null);
  useEffect(() => {
    if (!pushLink || handledPushLink.current === pushLink || role === null) return;
    handledPushLink.current = pushLink;
    refreshForPushTap(pushLink.payload, queryClient);
    const target = routeForPayload(pushLink.payload, role);
    if (target) navigate({ to: target, replace: pushLink.replace });
  }, [pushLink, role, navigate, queryClient]);

  useEffect(() => {
    if (Capacitor.isNativePlatform() || !("serviceWorker" in navigator)) return;
    const container = navigator.serviceWorker;
    const onMessage = (event: MessageEvent) => {
      const payload = readPushClickMessage(event.data);
      if (payload) setPushLink({ payload, replace: false });
    };
    container.addEventListener("message", onMessage);
    // addEventListener alone leaves messages queued until DOMContentLoaded;
    // a tap that cold-opens the tab can land before that.
    container.startMessages();
    return () => container.removeEventListener("message", onMessage);
  }, []);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    const handles: PluginListenerHandle[] = [];
    // Guards a race where the component unmounts before the lazy import
    // resolves — without it we'd attach a listener that's never removed.
    let cancelled = false;

    (async () => {
      // Lazy import keeps the plugin out of the web bundle (matches the
      // pattern from `src/lib/camera.ts`).
      const { PushNotifications } = await import("@capacitor/push-notifications");

      const tapped = await PushNotifications.addListener(
        "pushNotificationActionPerformed",
        (action) => {
          const data = action.notification.data as NotificationPayload;
          refreshForPushTap(data, queryClient);
          const target = routeForPayload(data, role);
          if (target) navigate({ to: target });
        },
      );
      if (cancelled) {
        tapped.remove();
        return;
      }
      handles.push(tapped);

      const received = await PushNotifications.addListener(
        "pushNotificationReceived",
        (notification) => {
          const data = notification.data as NotificationPayload;
          const t = i18n.getFixedT(langRef.current, "pro");
          // A job assigned while the Pro has the app open (SVC-322). Android
          // shows no notification in the foreground, so without this nothing
          // happened at all: found on device, Pro Home kept saying "No job
          // right now". Refresh, and offer the job rather than yanking them
          // off whatever they are doing — possibly typing a PIN at a door.
          if (data.event === "assigned" && role === "consumer" && data.booking_id) {
            const target = proJob(data.booking_id);
            void queryClient.invalidateQueries({ queryKey: ["pro-jobs"] });
            toast(t("pushToast.assignedTitle"), {
              description: t("pushToast.assignedBody"),
              action: { label: t("pushToast.open"), onClick: () => navigate({ to: target }) },
            });
            return;
          }
          // The reverse (SVC-348): the job was cancelled or taken off them.
          // Refresh Pro Home and the job screen if it is open, and say so. No
          // "Open": there is nothing to do there but read that it is gone.
          const gone = PRO_JOB_GONE_TOAST[data.event];
          if (gone && role === "consumer" && data.booking_id) {
            void queryClient.invalidateQueries({ queryKey: ["pro-jobs"] });
            void queryClient.invalidateQueries({ queryKey: ["booking", data.booking_id] });
            toast(t(gone.title), { description: t(gone.description) });
            return;
          }
          // Documents rejected with the app open (SVC-444). Not the push's own
          // body: "open the app" makes no sense here. Offered, not navigated to,
          // for the same reason as "assigned".
          if (data.event === "kyc_rejected") {
            const target = routeForPayload(data, role);
            if (!target) return;
            refreshAfterKycRejected(queryClient);
            toast(t("pushToast.kycRejectedTitle"), {
              description: t("pushToast.kycRejectedBody"),
              action: { label: t("pushToast.open"), onClick: () => navigate({ to: target }) },
            });
            return;
          }
          // A service came available with the app open (SVC-484): Android shows
          // nothing in the foreground, so refresh the tiles and the alert list
          // in place. No navigation, and no toast: the tile itself now says it.
          if (data.event === "service_available") {
            refreshAfterServiceAvailable(queryClient);
            return;
          }
          // A new option to price with the app open (SVC-487). Offered, like
          // "kyc_rejected". The push's own title, but not its body: the data
          // carries no service name or label, so the toast keeps only the
          // generic last line.
          if (data.event === "variant_added") {
            const target = routeForPayload(data, role);
            if (!target) return;
            refreshAfterVariantAdded(queryClient);
            toast(t("pushToast.variantAddedTitle"), {
              description: t("pushToast.variantAddedBody"),
              action: { label: t("pushToast.open"), onClick: () => navigate({ to: target }) },
            });
            return;
          }
          // A commission change with the app open (SVC-486). Offered, like
          // "variant_added". The data has no service name or percent, so the
          // body is generic; the Prices panel shows the detail.
          // Neutral on purpose: the data has no kind, so a scheduled change, a decrease applied today and a cancellation look the same.
          if (data.event === "commission_change") {
            const target = routeForPayload(data, role);
            if (!target) return;
            refreshAfterCommissionChange(queryClient);
            toast(t("pushToast.commissionChangeTitle"), {
              description: t("pushToast.commissionChangeBody"),
              action: { label: t("pushToast.open"), onClick: () => navigate({ to: target }) },
            });
            return;
          }
          // A request resolved with the app open (SVC-439). Offered, like
          // "variant_added"; the list and the badge refetch either way. The
          // data has no service name, so the body is generic.
          if (SERVICE_REQUEST_EVENTS.has(data.event)) {
            const target = routeForPayload(data, role);
            if (!target) return;
            refreshServiceRequests(queryClient);
            toast(t(SERVICE_REQUEST_TOAST_TITLE[data.event]), {
              description: t("pushToast.serviceRequestBody"),
              action: { label: t("pushToast.open"), onClick: () => navigate({ to: target }) },
            });
            return;
          }
          if (!shouldAutoRouteForeground(data, role)) return;
          const target = routeForPayload(data, role);
          if (target) navigate({ to: target });
        },
      );
      if (cancelled) {
        received.remove();
        return;
      }
      handles.push(received);
    })();

    return () => {
      cancelled = true;
      handles.forEach((h) => h.remove());
    };
  }, [role, navigate, queryClient]);
}
