/**
 * An API failure in the screen's language (SVC-375, SVC-509).
 *
 * The backend tags select errors with a stable `code` (SVC-257); those are
 * mapped to `errors.<CODE>` in common.json. The rule, in every language:
 *
 * - Not an ApiError (a network failure's "Failed to fetch") → the caller's
 *   fallback, never a raw browser string.
 * - An ApiError ≥ 500 is our failure: a known code → its curated translation
 *   (English included); otherwise → the caller's fallback. Never the raw
 *   message — it is either apiFetch's "API error: 500 …" placeholder or an
 *   AppException message that can carry exception text (SVC-509).
 * - An ApiError < 500 is user copy (see the 4xx `detail` policy in api.ts):
 *   English shows the backend's message; hi/mr show a known code's
 *   translation, else the backend's English message (better than a generic
 *   line that hides what went wrong).
 */
import { ApiError } from "@/lib/api";
import i18n from "./index";
import type { AppLanguage } from "./languages";

export function errorText(err: unknown, fallback: string, lang: AppLanguage = "en"): string {
  if (!(err instanceof ApiError)) return fallback;
  const key = `errors.${err.code}`;
  const known = !!err.code && i18n.exists(key, { lng: "en", ns: "common" });
  if (err.status >= 500) {
    return known ? i18n.getFixedT(lang, "common")(key) : fallback;
  }
  if (lang === "en" || !known) return err.message;
  return i18n.getFixedT(lang, "common")(key);
}
