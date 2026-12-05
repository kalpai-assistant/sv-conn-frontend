/**
 * The SP's service request tracker (SVC-439): every request they proposed,
 * newest first, with what the admin decided and the next step. Archived rows
 * (adopted, or dismissed over 7 days ago — the backend decides) sit greyed in
 * a section at the bottom.
 *
 * Opening it marks every resolved request seen, once, which clears the badge
 * on the avatar and the profile link. `focus` (a push tap) scrolls to that row
 * and outlines it for a few seconds.
 */
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";
import {
  type API_SpServiceRequestListItem,
  useAdoptRecommendation,
  useDismissServiceRequest,
  useMarkServiceRequestsSeen,
  useServiceRequests,
} from "@/hooks/useApi";
import { errorText } from "@/i18n/errors";
import { useT } from "@/i18n/LanguageProvider";
import { ApiError } from "@/lib/api";
import { ServiceRequestRow } from "./ServiceRequestRow";

const HIGHLIGHT_MS = 4000;

export function ServiceRequestTracker({ focus }: { focus?: string }) {
  const { t, lang } = useT("provider");
  const navigate = useNavigate();
  const list = useServiceRequests();
  const seen = useMarkServiceRequestsSeen();
  const dismiss = useDismissServiceRequest();
  const adopt = useAdoptRecommendation();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [adoptError, setAdoptError] = useState<{ id: string; message: string } | null>(null);
  const [highlight, setHighlight] = useState<string | null>(null);

  // Once per visit, also under StrictMode's double effect.
  const seenSent = useRef(false);
  const { mutate: markSeen } = seen;
  useEffect(() => {
    if (seenSent.current) return;
    seenSent.current = true;
    markSeen();
  }, [markSeen]);

  // Scroll to the pushed row once the list has it.
  const focusedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!focus || !list.data || focusedFor.current === focus) return;
    if (!list.data.some((row) => row.id === focus)) return;
    focusedFor.current = focus;
    document.getElementById(`sr-${focus}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
    setHighlight(focus);
  }, [focus, list.data]);

  // Its own effect: a list refetch inside the window must not cancel the clear.
  useEffect(() => {
    if (!highlight) return;
    const timer = window.setTimeout(() => setHighlight(null), HIGHLIGHT_MS);
    return () => window.clearTimeout(timer);
  }, [highlight]);

  // SVC-508: a failed dismiss says so. The row keeps its Dismiss button: the
  // list refetches on settle and shows the server's state.
  const onDismiss = (id: string) => {
    setBusyId(id);
    dismiss.mutate(id, {
      // The server's message when it answered; our copy when it didn't (a
      // network TypeError would otherwise show "Failed to fetch").
      onError: (err) =>
        toast.error(
          err instanceof ApiError
            ? errorText(err, t("serviceRequests.dismissFailed"), lang)
            : t("serviceRequests.dismissFailed"),
        ),
      onSettled: () => setBusyId(null),
    });
  };

  const onAdopt = (row: API_SpServiceRequestListItem) => {
    setBusyId(row.id);
    setAdoptError(null);
    adopt.mutate(row.id, {
      onSuccess: ({ service_id }) =>
        void navigate({ to: "/provider/profile", search: { pricing: service_id } }),
      onError: (err) =>
        setAdoptError({
          id: row.id,
          message:
            err instanceof ApiError && err.status === 422
              ? t("serviceRequests.adoptInactive")
              : t("serviceRequests.adoptFailed"),
        }),
      onSettled: () => setBusyId(null),
    });
  };

  if (list.isLoading) {
    return (
      <div className="mt-6 space-y-3" aria-busy="true">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  if (list.isError || !list.data) {
    return (
      <div className="mt-10 text-center">
        <p className="text-sm text-muted-foreground">{t("serviceRequests.loadError")}</p>
        <button
          type="button"
          onClick={() => void list.refetch()}
          className="mt-3 text-sm font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {t("serviceRequests.retry")}
        </button>
      </div>
    );
  }

  if (list.data.length === 0) {
    return (
      <div className="mt-10 text-center">
        <p className="font-semibold text-foreground">{t("serviceRequests.emptyTitle")}</p>
        <p className="mt-1 text-sm text-muted-foreground">{t("serviceRequests.emptyBody")}</p>
        <Link
          to="/provider/request-service"
          className="mt-4 inline-flex text-sm font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {t("services.requestEntry")}
        </Link>
      </div>
    );
  }

  const active = list.data.filter((row) => !row.archived);
  const archived = list.data.filter((row) => row.archived);
  const renderRow = (row: API_SpServiceRequestListItem) => (
    <ServiceRequestRow
      key={row.id}
      row={row}
      highlighted={highlight === row.id}
      busy={busyId === row.id}
      error={adoptError?.id === row.id ? adoptError.message : null}
      onDismiss={onDismiss}
      onAdopt={onAdopt}
    />
  );

  return (
    <div className="mt-6 space-y-6">
      {active.length > 0 && <ul className="space-y-3">{active.map(renderRow)}</ul>}
      {archived.length > 0 && (
        <section aria-labelledby="service-requests-archived">
          <h2
            id="service-requests-archived"
            className="text-sm font-semibold uppercase tracking-wide text-muted-foreground"
          >
            {t("serviceRequests.archived")}
          </h2>
          <ul className="mt-3 space-y-3">{archived.map(renderRow)}</ul>
        </section>
      )}
    </div>
  );
}
