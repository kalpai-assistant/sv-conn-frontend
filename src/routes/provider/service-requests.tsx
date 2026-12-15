import { createFileRoute, useSearch } from "@tanstack/react-router";
import { z } from "zod";
import { BackButton } from "@/components/BackButton";
import { ServiceRequestTracker } from "@/components/provider/service-requests/ServiceRequestTracker";
import { useT } from "@/i18n/LanguageProvider";

// SVC-439: a resolution push opens this with ?focus=<service_request_id>.
const searchSchema = z.object({
  focus: z.string().optional().catch(undefined),
});

export const Route = createFileRoute("/provider/service-requests")({
  validateSearch: searchSchema,
  component: ServiceRequestsPage,
});

function ServiceRequestsPage() {
  const { t } = useT("provider");
  const { focus } = useSearch({ from: "/provider/service-requests" });

  return (
    <div className="min-h-screen p-6 pb-24">
      <div className="flex items-center gap-3">
        <BackButton fallbackTo="/provider/profile" />
        <h1 className="text-xl font-semibold text-foreground">{t("serviceRequests.title")}</h1>
      </div>
      <ServiceRequestTracker focus={focus} />
    </div>
  );
}
