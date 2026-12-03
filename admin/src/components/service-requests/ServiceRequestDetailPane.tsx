/**
 * The right-hand pane: one service request, what it resembles, and the actions.
 * Names, descriptions and reasons come from SPs and admins, so every value is
 * rendered as text.
 *
 * Approve (SVC-441) and the two rejects (SVC-442) open a dialog each. Support
 * never gets any action: their line says the queue is read-only for them. The SP
 * line shows their KYC, because approve adds the service to them whatever it is.
 *
 * After an action the pane shows the detail the POST returned, so the resolution
 * appears without a second fetch. The pane is keyed by request id, so that never
 * shows under another row. An approved request links to its new service.
 */
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { CheckCircle2, ListChecks, TriangleAlert, XCircle } from "lucide-react";
import { ErrorState } from "@/components/ErrorState";
import { LoadingState } from "@/components/LoadingState";
import { ApproveServiceDialog } from "@/components/service-requests/ApproveServiceDialog";
import { RecommendServiceDialog } from "@/components/service-requests/RecommendServiceDialog";
import { RejectWithReasonDialog } from "@/components/service-requests/RejectWithReasonDialog";
import { SpBanLine } from "@/components/service-requests/SpBanLine";
import { AccountPill, KycStatusPill } from "@/components/teams/TeamBadges";
import { Button } from "@/components/ui/button";
import { formatKycAge } from "@/lib/kyc";
import {
  formatMatch,
  formatPriceWithUnit,
  isLikelyDuplicate,
  serviceRequestPath,
  serviceRequestStatusLabel,
  type ServiceRequestDetail,
  type ServiceRequestRow,
  type ServiceRequestStatus,
  type SimilarPendingRequest,
  type SimilarService,
} from "@/lib/service-requests";
import { useApiGet } from "@/lib/use-api-get";

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

type Dialog = "approve" | "reason" | "recommend" | null;

const STATUS_PILL: Record<ServiceRequestStatus, string> = {
  PENDING: "bg-secondary text-secondary-foreground",
  APPROVED: "bg-success/15 text-foreground",
  REJECTED_WITH_REASON: "bg-destructive/15 text-foreground",
  REJECTED_WITH_RECOMMENDATION: "bg-destructive/15 text-foreground",
};

export function ServiceRequestStatusPill({ status }: { status: ServiceRequestStatus }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_PILL[status]}`}
    >
      {serviceRequestStatusLabel(status)}
    </span>
  );
}

function Score({ score }: { score: number }) {
  return <span className="shrink-0 tabular-nums text-muted-foreground">{formatMatch(score)}</span>;
}

function SimilarServices({ hits }: { hits: SimilarService[] }) {
  return (
    <section aria-label="Similar existing services" className="space-y-2">
      <h3 className="text-sm font-medium">Similar existing services</h3>
      {hits.length === 0 ? (
        <p className="text-sm text-muted-foreground">No similar services in the catalog.</p>
      ) : (
        <ul className="space-y-1 text-sm">
          {hits.map((hit) => (
            <li key={hit.service_id} className="flex items-baseline gap-2">
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                {hit.service_name} · {hit.category_name} ·{" "}
                <span className="tabular-nums">
                  {formatPriceWithUnit(hit.base_price, hit.price_unit)}
                </span>
              </span>
              <Score score={hit.score} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function SimilarPending({ hits }: { hits: SimilarPendingRequest[] }) {
  const anyDuplicate = hits.some((hit) => isLikelyDuplicate(hit.score));
  return (
    <section aria-label="Similar pending requests" className="space-y-2">
      <h3 className="text-sm font-medium">Similar pending requests from other SPs</h3>
      {hits.length === 0 ? (
        <p className="text-sm text-muted-foreground">No other SP has proposed anything similar.</p>
      ) : (
        <ul className="space-y-1 text-sm">
          {hits.map((hit) => {
            const duplicate = isLikelyDuplicate(hit.score);
            return (
              <li key={hit.request_id} className="flex items-baseline gap-2">
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  {hit.proposed_name} · from {hit.sp_display_name}
                </span>
                <Score score={hit.score} />
                {duplicate && (
                  <TriangleAlert
                    role="img"
                    aria-label="Likely duplicate"
                    className="h-4 w-4 shrink-0 self-center text-destructive"
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
      {anyDuplicate && (
        <p className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-foreground">
          Consider waiting for one to be resolved, or batch-handle together.
        </p>
      )}
    </section>
  );
}

function Resolution({ detail }: { detail: ServiceRequestDetail }) {
  const age = formatKycAge(detail.resolved_at);
  const approved = detail.status === "APPROVED";
  return (
    <div
      className={`rounded-lg border p-4 ${
        approved ? "border-success/40 bg-success/10" : "border-destructive/30 bg-destructive/5"
      }`}
    >
      {detail.status === "APPROVED" && (
        <p className="text-sm text-foreground [overflow-wrap:anywhere]">
          Added to the catalog as{" "}
          {detail.created_service_id ? (
            <Link
              to="/operator/catalog/services/$serviceId"
              params={{ serviceId: detail.created_service_id }}
              className={`rounded-sm font-medium text-primary underline underline-offset-2 ${FOCUS}`}
            >
              {detail.created_service_name ?? "the new service"}
            </Link>
          ) : (
            <span className="font-medium">{detail.created_service_name ?? "a service"}</span>
          )}
        </p>
      )}
      {detail.status === "REJECTED_WITH_REASON" && (
        <>
          <p className="text-sm font-medium text-destructive">Rejection reason</p>
          <p className="mt-1 text-sm whitespace-pre-wrap text-foreground [overflow-wrap:anywhere]">
            {detail.rejection_reason}
          </p>
        </>
      )}
      {detail.status === "REJECTED_WITH_RECOMMENDATION" && (
        <p className="text-sm text-foreground [overflow-wrap:anywhere]">
          Rejected: the SP was pointed at{" "}
          <span className="font-medium">
            {detail.recommended_service_name ?? "an existing service"}
          </span>
        </p>
      )}
      {age && <p className="mt-2 text-xs text-muted-foreground">Resolved {age}</p>}
    </div>
  );
}

function Actions({
  canAct,
  onOpen,
}: {
  canAct: boolean;
  onOpen: (dialog: Exclude<Dialog, null>) => void;
}) {
  if (!canAct) {
    return (
      <p className="text-sm text-muted-foreground">Read-only: your role can't approve or reject.</p>
    );
  }
  return (
    <section aria-label="Actions" className="space-y-2">
      <div className="flex flex-wrap gap-3">
        <Button className={FOCUS} onClick={() => onOpen("approve")}>
          <CheckCircle2 />
          Approve
        </Button>
        <Button variant="destructive" className={FOCUS} onClick={() => onOpen("reason")}>
          <XCircle />
          Reject with reason
        </Button>
        <Button variant="outline" className={FOCUS} onClick={() => onOpen("recommend")}>
          <ListChecks />
          Reject with recommendation
        </Button>
      </div>
    </section>
  );
}

export function ServiceRequestDetailPane({
  row,
  canAct,
  onChanged,
}: {
  row: ServiceRequestRow;
  canAct: boolean;
  /** An action went through, or turned out stale: the queue and badge refetch. */
  onChanged: () => void;
}) {
  const detail = useApiGet<ServiceRequestDetail>(serviceRequestPath(row.id));
  // What an action returned. Wins over the fetch, which may still be the PENDING one.
  const [resolved, setResolved] = useState<ServiceRequestDetail | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const data = resolved ?? (detail.status === "ready" ? detail.data : null);

  function onResolved(next: ServiceRequestDetail) {
    setResolved(next);
    setDialog(null);
    onChanged();
  }

  function onStale() {
    setResolved(null);
    detail.refresh();
    onChanged();
  }
  const status = data?.status ?? row.status;
  const submitted = formatKycAge(data?.created_at ?? row.created_at);

  return (
    <div className="space-y-5 rounded-lg border bg-card p-4">
      <header className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="min-w-0 text-lg font-semibold [overflow-wrap:anywhere]">
            {data?.proposed_name ?? row.proposed_name}
          </h2>
          <ServiceRequestStatusPill status={status} />
        </div>
      </header>

      {detail.status === "loading" && <LoadingState rows={4} />}
      {detail.status === "error" && (
        <ErrorState message="Couldn't load this service request." onRetry={detail.retry} />
      )}

      {data && (
        <>
          <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
            <dt className="text-muted-foreground">Proposed by</dt>
            <dd className="space-y-1">
              <span className="block [overflow-wrap:anywhere]">
                {data.sp.display_name}
                {data.sp.display_name !== data.sp.phone && (
                  <span className="text-muted-foreground"> · {data.sp.phone}</span>
                )}
              </span>
              <span className="flex flex-wrap gap-1.5">
                <KycStatusPill status={data.sp.kyc_status} />
                {!data.sp.is_active && <AccountPill active={false} />}
              </span>
              {data.sp.active_ban && (
                <SpBanLine
                  ban={data.sp.active_ban}
                  spUserId={data.sp.user_id}
                  spName={data.sp.display_name}
                  canClear={canAct}
                  onChanged={onStale}
                />
              )}
            </dd>
            {submitted && (
              <>
                <dt className="text-muted-foreground">Submitted</dt>
                <dd>{submitted}</dd>
              </>
            )}
            <dt className="text-muted-foreground">Proposed category</dt>
            <dd className="[overflow-wrap:anywhere]">{data.category_name}</dd>
            {data.status === "APPROVED" && data.created_service_category_name && (
              <>
                <dt className="text-muted-foreground">Final category</dt>
                <dd className="[overflow-wrap:anywhere]">{data.created_service_category_name}</dd>
              </>
            )}
          </dl>

          <div className="space-y-1">
            <p className="text-sm text-muted-foreground">Description</p>
            <p className="text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">
              {data.proposed_description}
            </p>
          </div>

          <p className="text-sm">
            <span className="text-muted-foreground">SP's proposed price: </span>
            <span className="tabular-nums">
              {formatPriceWithUnit(data.proposed_price, data.proposed_price_unit)}
            </span>
          </p>

          {data.status === "PENDING" ? (
            <>
              <SimilarServices hits={data.similar_services} />
              <SimilarPending hits={data.similar_pending} />
              <Actions canAct={canAct} onOpen={setDialog} />
            </>
          ) : (
            <Resolution detail={data} />
          )}
        </>
      )}

      {data && canAct && (
        <>
          <ApproveServiceDialog
            open={dialog === "approve"}
            detail={data}
            onClose={() => setDialog(null)}
            onResolved={onResolved}
            onStale={onStale}
          />
          <RejectWithReasonDialog
            open={dialog === "reason"}
            requestId={data.id}
            proposedName={data.proposed_name}
            onClose={() => setDialog(null)}
            onResolved={onResolved}
            onStale={onStale}
          />
          <RecommendServiceDialog
            open={dialog === "recommend"}
            requestId={data.id}
            proposedName={data.proposed_name}
            similar={data.similar_services}
            onClose={() => setDialog(null)}
            onResolved={onResolved}
            onStale={onStale}
          />
        </>
      )}
    </div>
  );
}
