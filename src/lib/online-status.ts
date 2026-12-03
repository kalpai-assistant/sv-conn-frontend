/**
 * Shared rules for the online/offline control (SVC-508 item 10): the SP and
 * the Pro follow the same two, so they live here once.
 */
import type { AppLanguage } from "@/i18n/languages";
import { errorText } from "@/i18n/errors";
import { ApiError } from "@/lib/api";

/**
 * What a failed status change says (SVC-509's rule, applied locally until
 * `errorText` itself adopts it).
 *
 * A 4xx is the server refusing for a reason the user can act on, and its
 * detail is user copy by policy, so `errorText` shows it (or its translated
 * code). Anything else, such as a network TypeError ("Failed to fetch") or a
 * 5xx ("API error: 500"), is our fault or the network's, so the screen's own
 * copy is shown instead.
 */
export function onlineToggleErrorText(err: unknown, fallback: string, lang: AppLanguage): string {
  if (err instanceof ApiError && err.status < 500) return errorText(err, fallback, lang);
  return fallback;
}

/**
 * Which way the switch may move, given KYC.
 *
 * Going on needs "verified": dispatch filters on KYC, so an enabled
 * "Go online" for anyone else would promise work that can't come. Going off
 * is always allowed: someone whose KYC lapsed while online must not be stuck
 * online with a greyed-out button. The backend never refuses is_online=false.
 * This is the Pro's rule (`proOnlineSwitch`), applied to the SP too.
 */
export function onlineMoves(isVerified: boolean): { canGoOnline: boolean; canGoOffline: boolean } {
  return { canGoOnline: isVerified, canGoOffline: true };
}
