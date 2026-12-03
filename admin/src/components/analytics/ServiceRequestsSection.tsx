/**
 * "Service requests" on the Supply page (SVC-443): SPs proposing new catalog
 * services and how admins handle them. Its own call to
 * /admin/analytics/service-requests with the page's weeks, and its own loading,
 * error and empty states, so it shows whether the supply data is empty, loading
 * or failed, and a failure here never hides the supply charts.
 *
 * Definitions: sv-conn-backend ADMIN.md "Service requests (SVC-443)".
 */
import { ErrorState } from "@/components/ErrorState";
import { LoadingState } from "@/components/LoadingState";
import {
  formatResolutionTime,
  formatNOfN,
  formatPct,
  formatSignedCount,
  serviceRequestsPath,
  toCategoryBars,
  toRequestWeekSeries,
  type ServiceRequestsResponse,
  type WeeksOption,
} from "@/lib/analytics";
import { useApiGet } from "@/lib/use-api-get";
import { StatTile } from "./parts";
import {
  ApprovalBreakdownChart,
  RequestVolumeChart,
  ResolutionTimeChart,
  TopCategoriesChart,
} from "./ServiceRequestsCharts";

export function ServiceRequestsSection({ weeks }: { weeks: WeeksOption }) {
  const result = useApiGet<ServiceRequestsResponse>(serviceRequestsPath(weeks));

  return (
    <section aria-labelledby="service-requests-heading" className="space-y-4">
      <div className="space-y-1">
        <h2 id="service-requests-heading" className="text-lg font-semibold tracking-tight">
          Service requests
        </h2>
        <p className="text-sm text-muted-foreground">
          New services SPs asked to add to the catalog, and how admins resolved them.
        </p>
      </div>
      {result.status === "loading" && <LoadingState rows={3} />}
      {result.status === "error" && (
        <ErrorState message="Couldn't load the service request metrics." onRetry={result.retry} />
      )}
      {result.status === "ready" && <ServiceRequestsBody data={result.data} />}
    </section>
  );
}

function ServiceRequestsBody({ data }: { data: ServiceRequestsResponse }) {
  const t = data.totals;
  const series = toRequestWeekSeries(data.weekly);
  return (
    <>
      <div
        role="region"
        aria-label="Service request totals"
        className="grid grid-cols-2 gap-3 lg:grid-cols-5"
      >
        <StatTile
          label="Pending requests"
          value={String(data.pending.current)}
          change={{
            text: formatSignedCount(data.pending.change),
            // A longer queue isn't good or bad by itself: no colour.
            direction: null,
            against: `vs 30 days ago (${data.pending.thirty_days_ago})`,
          }}
        />
        <StatTile
          label="Approval rate"
          value={formatPct(t.approval_rate)}
          detail={`${t.approved} approved of ${t.resolved} resolved`}
        />
        <StatTile
          label="Time to resolution, p90"
          value={formatResolutionTime(t.p90_hours)}
          detail={`p50 ${formatResolutionTime(t.p50_hours)}`}
        />
        <StatTile
          label="Requests with suggestions"
          value={formatPct(t.hit_rate)}
          detail={`${formatNOfN(t.with_hits, t.submitted)} submitted`}
        />
        <StatTile label="Spam-flagged SPs" value={String(data.spam_flagged_sps)} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <RequestVolumeChart weeks={series} />
        <ApprovalBreakdownChart weeks={series} />
      </div>
      {/* items-start: the top-categories card is as tall as its bars, not
          stretched to the line chart beside it (SVC-508). */}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <ResolutionTimeChart weeks={series} />
        <TopCategoriesChart categories={toCategoryBars(data.top_categories)} />
      </div>
    </>
  );
}
