import { useCallback } from "react";
import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { z } from "zod";
import { BackButton } from "@/components/BackButton";
import {
  RequestServiceFlow,
  type RequestStep,
} from "@/components/provider/request-service/RequestServiceFlow";
import { useT } from "@/i18n/LanguageProvider";

// SVC-438: the step lives in the URL so Back (arrow or hardware) goes back
// one step. Anything unknown starts at the first.
const searchSchema = z.object({
  step: z.enum(["1", "2", "3", "done"]).optional().catch(undefined),
});

export const Route = createFileRoute("/provider/request-service")({
  validateSearch: searchSchema,
  component: RequestServicePage,
});

function RequestServicePage() {
  const { t } = useT("provider");
  const { step } = useSearch({ from: "/provider/request-service" });
  const navigate = useNavigate();

  const goTo = useCallback(
    (next: RequestStep, opts?: { replace?: boolean }) =>
      void navigate({
        to: "/provider/request-service",
        search: { step: next },
        replace: opts?.replace,
      }),
    [navigate],
  );

  return (
    <div className="min-h-screen p-6 pb-24">
      <div className="flex items-center gap-3">
        <BackButton fallbackTo="/provider/profile" />
        <h1 className="text-xl font-semibold text-foreground">{t("requestService.title")}</h1>
      </div>
      <RequestServiceFlow
        step={step ?? "1"}
        goTo={goTo}
        onExit={() => void navigate({ to: "/provider/profile", replace: true })}
      />
    </div>
  );
}
