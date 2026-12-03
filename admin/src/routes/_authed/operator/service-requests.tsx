/**
 * The service request review queue (SVC-440): the queue on the left, one request's
 * detail on the right. Below lg they stack, as on the KYC queue. Names come from
 * SPs, so every value here is rendered as text.
 *
 * After a reject (SVC-442), or a refusal that shows the screen was out of date, the
 * queue and the sidebar badge refetch. The resolved row stays selected, so its
 * pane keeps showing the resolution until the admin picks another row.
 *
 * The filter, sort and page live in the URL. The selection doesn't, the same as
 * the KYC queue. The status is a row of links and the sort a dropdown, so the two
 * don't read as two filters.
 */
import { useEffect, useId, useRef, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { LoadingState } from "@/components/LoadingState";
import {
  ServiceRequestDetailPane,
  ServiceRequestStatusPill,
} from "@/components/service-requests/ServiceRequestDetailPane";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatKycAge } from "@/lib/kyc";
import {
  SR_PAGE_SIZE,
  SR_SORTS,
  SR_TABS,
  SR_TAB_COPY,
  canReviewServiceRequests,
  finalCategoryIfMoved,
  serviceRequestsPath,
  validateServiceRequestSearch,
  type ServiceRequestRow,
  type ServiceRequestSearch,
  type ServiceRequestSort,
  type ServiceRequestTab,
} from "@/lib/service-requests";
import { useRefreshServiceRequestsBadge } from "@/lib/service-requests-badge";
import { useApiGet } from "@/lib/use-api-get";

export const Route = createFileRoute("/_authed/operator/service-requests")({
  component: ServiceRequestsPage,
  validateSearch: validateServiceRequestSearch,
});

function searchFor(
  tab: ServiceRequestTab,
  sort: ServiceRequestSort,
  page: number,
): ServiceRequestSearch {
  return {
    tab: tab === "pending" ? undefined : tab,
    sort: sort === "newest" ? undefined : sort,
    page: page > 1 ? page : undefined,
  };
}

// The name and age share the top line, and the pill gets a line of its own, so a
// long label like "Rejected, existing service recommended" never squeezes the SP's
// name or the category.
function QueueRowContent({ row, tab }: { row: ServiceRequestRow; tab: ServiceRequestTab }) {
  const age = formatKycAge(row.created_at);
  return (
    <div className="min-w-0 flex-1 space-y-0.5">
      <div className="flex items-baseline gap-3">
        <p className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
          {row.proposed_name}
        </p>
        {age && <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{age}</span>}
      </div>
      <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
        {row.sp_display_name}
      </p>
      <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
        Proposed: {row.category_name}
        {finalCategoryIfMoved(row) && <> → {finalCategoryIfMoved(row)}</>}
      </p>
      {tab !== "pending" && (
        <div className="pt-1">
          <ServiceRequestStatusPill status={row.status} />
        </div>
      )}
    </div>
  );
}

function SegmentLinks<T extends string>({
  label,
  options,
  active,
  searchOf,
}: {
  label: string;
  options: { value: T; label: string }[];
  active: T;
  searchOf: (value: T) => ServiceRequestSearch;
}) {
  return (
    <nav aria-label={label} className="flex flex-wrap gap-1 rounded-lg bg-muted p-1">
      {options.map((option) => {
        const isActive = option.value === active;
        return (
          <Link
            key={option.value}
            to="/operator/service-requests"
            search={searchOf(option.value)}
            aria-current={isActive ? "page" : undefined}
            className={`rounded-md px-3 py-1.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              isActive
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {option.label}
          </Link>
        );
      })}
    </nav>
  );
}

function ServiceRequestsPage() {
  const { admin } = Route.useRouteContext();
  const search = Route.useSearch();
  const tab: ServiceRequestTab = search.tab ?? "pending";
  const sort: ServiceRequestSort = search.sort ?? "newest";
  const page = search.page ?? 1;
  const copy = SR_TAB_COPY[tab];
  const canAct = canReviewServiceRequests(admin.role);
  const navigate = Route.useNavigate();
  const sortId = useId();
  const refreshBadge = useRefreshServiceRequestsBadge();

  const queuePath = serviceRequestsPath(tab, sort, page);
  const queue = useApiGet<ServiceRequestRow[]>(queuePath);
  const [selected, setSelected] = useState<ServiceRequestRow | null>(null);
  const detailRef = useRef<HTMLElement>(null);

  // A selection belongs to the list it was picked from. This also catches Back.
  useEffect(() => {
    setSelected(null);
  }, [queuePath]);

  useEffect(() => {
    if (selected) {
      // The pane scrolls on its own and outlives the row, so each row opens at the top.
      if (detailRef.current) {
        detailRef.current.scrollTop = 0;
      }
      if (window.matchMedia?.("(max-width: 1023px)").matches) {
        detailRef.current?.scrollIntoView({ block: "start" });
      }
    }
  }, [selected]);

  const rows = queue.status === "ready" ? queue.data : null;

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Service requests</h1>
        <p className="text-sm text-muted-foreground">{copy.subhead}</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <SegmentLinks
          label="Service request filters"
          options={SR_TABS}
          active={tab}
          searchOf={(value) => searchFor(value, sort, 1)}
        />
        <div className="flex items-center gap-2 sm:ml-auto">
          <Label htmlFor={sortId} className="shrink-0">
            Sort by
          </Label>
          <Select
            value={sort}
            onValueChange={(value) =>
              navigate({ search: searchFor(tab, value as ServiceRequestSort, 1) })
            }
          >
            <SelectTrigger id={sortId} className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SR_SORTS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section aria-label="Service request queue" className="min-w-0 space-y-3">
          {queue.status === "loading" && <LoadingState rows={5} />}
          {queue.status === "error" && (
            <ErrorState message="Couldn't load the service requests." onRetry={queue.retry} />
          )}
          {rows?.length === 0 && page > 1 && (
            <EmptyState message="Nothing on this page." detail="Go back to see earlier rows." />
          )}
          {rows?.length === 0 && page === 1 && (
            <EmptyState message={copy.emptyHead} detail={copy.emptyBody} />
          )}
          {rows && rows.length > 0 && (
            <ul className="divide-y overflow-hidden rounded-lg border">
              {rows.map((row) => {
                const isSelected = row.id === selected?.id;
                return (
                  <li key={row.id}>
                    <button
                      type="button"
                      aria-current={isSelected ? "true" : undefined}
                      onClick={() => setSelected(row)}
                      className={`flex w-full items-center gap-3 p-3 text-left transition-colors hover:bg-secondary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${
                        isSelected ? "bg-secondary" : ""
                      }`}
                    >
                      <QueueRowContent row={row} tab={tab} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {rows && <Pager tab={tab} sort={sort} page={page} rowCount={rows.length} />}
        </section>

        <section
          aria-label="Service request detail"
          ref={detailRef}
          // Night mode only swaps our tokens, so Chrome would draw this pane's
          // scrollbar white without color-scheme.
          className={`min-w-0 scroll-mt-4 [color-scheme:light_dark] lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto ${
            selected ? "" : "hidden lg:block"
          }`}
        >
          {selected ? (
            <ServiceRequestDetailPane
              key={selected.id}
              row={selected}
              canAct={canAct}
              onChanged={() => {
                queue.refresh();
                refreshBadge();
              }}
            />
          ) : (
            <div className="rounded-lg border border-dashed">
              <EmptyState message="Select a request to compare it with the catalog." />
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

/** There's no total, so a full page means there may be more. */
function Pager({
  tab,
  sort,
  page,
  rowCount,
}: {
  tab: ServiceRequestTab;
  sort: ServiceRequestSort;
  page: number;
  rowCount: number;
}) {
  const hasNext = rowCount === SR_PAGE_SIZE;
  if (page === 1 && !hasNext) {
    return null;
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-muted-foreground">Page {page}</p>
      <div className="flex gap-2">
        {page > 1 ? (
          <Button variant="outline" size="sm" className="focus-visible:ring-2" asChild>
            <Link to="/operator/service-requests" search={searchFor(tab, sort, page - 1)}>
              Previous
            </Link>
          </Button>
        ) : (
          <Button variant="outline" size="sm" disabled>
            Previous
          </Button>
        )}
        {hasNext ? (
          <Button variant="outline" size="sm" className="focus-visible:ring-2" asChild>
            <Link to="/operator/service-requests" search={searchFor(tab, sort, page + 1)}>
              Next
            </Link>
          </Button>
        ) : (
          <Button variant="outline" size="sm" disabled>
            Next
          </Button>
        )}
      </div>
    </div>
  );
}
