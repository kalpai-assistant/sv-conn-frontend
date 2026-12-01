/**
 * SVC-439: the SP's unseen service-request resolutions, for the badge on the
 * account avatar (Home, Jobs, Earnings) and the profile's "My service
 * requests" link. Runs the summary query only for a provider, so a consumer or
 * a team Pro (consumer-role) never calls it.
 */
import { useServiceRequestSummary } from "@/hooks/useApi";
import { useT } from "@/i18n/LanguageProvider";
import { useOptionalAuth } from "@/lib/auth-context";

export function useServiceRequestBadge(): { count: number; label: string } {
  const user = useOptionalAuth()?.user;
  const { t } = useT("provider");
  const summary = useServiceRequestSummary({ enabled: user?.role === "provider" });
  const count = summary.data?.unseen_resolved_count ?? 0;
  return { count, label: t("serviceRequests.avatarBadge", { count }) };
}
