/**
 * SVC-439: "My service requests" beside "+ Request a new service" on the
 * profile, with the unseen count. Its own component so the summary query runs
 * only where the link shows (never in onboarding).
 */
import { Link } from "@tanstack/react-router";
import { ListChecks } from "lucide-react";
import { useServiceRequestBadge } from "@/hooks/useServiceRequestBadge";
import { useT } from "@/i18n/LanguageProvider";

export function MyServiceRequestsLink() {
  const { t } = useT("provider");
  const { count } = useServiceRequestBadge();
  return (
    <Link
      to="/provider/service-requests"
      aria-label={count > 0 ? t("services.myRequestsUnseen", { count }) : undefined}
      className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-primary focus-visible:ring-2 focus-visible:ring-primary"
    >
      <ListChecks className="h-4 w-4" aria-hidden />
      {t("services.myRequests")}
      {count > 0 && (
        <span
          aria-hidden
          data-testid="my-requests-count"
          className="flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-[11px] font-semibold leading-none text-destructive-foreground"
        >
          {count > 9 ? "9+" : count}
        </span>
      )}
    </Link>
  );
}
