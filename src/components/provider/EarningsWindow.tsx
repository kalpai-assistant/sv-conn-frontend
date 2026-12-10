/**
 * The window half of an earnings screen (SVC-260): the picker, the window's
 * figure, its chart and the jobs that made it up. Shared by the SP's Earnings
 * tab and the per-Pro view (SVC-323), so there is one chart and one job row.
 *
 * The four states — loading, error, zero, data — stay distinct, as the
 * Earnings tab's header explains: a failed window shows a retry and no figure,
 * never ₹0.
 */
import { AlertCircle, Receipt } from "lucide-react";

import { WeekEarningsChart } from "@/components/provider/WeekEarningsChart";
import { MonthEarningsChart } from "@/components/provider/MonthEarningsChart";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate, formatRupees } from "@/i18n/format";
import { useT } from "@/i18n/LanguageProvider";
import type { AppLanguage } from "@/i18n/languages";
import { payoutState } from "@/lib/payout-status";
import type { API_EarningsResponse, EarningsRange } from "@/hooks/useApi";
import { proLabel, type ByProRange, type EarningsBookingItemWithPro } from "@/hooks/useProEarnings";
import { rangeMeta } from "@/lib/earnings-ranges";

export function RangeTabs<R extends ByProRange>({
  ranges,
  value,
  onChange,
  label,
}: {
  ranges: R[];
  value: R;
  onChange: (range: R) => void;
  label?: string;
}) {
  const { t } = useT("provider");
  return (
    <div
      role="tablist"
      aria-label={label ?? t("earnings.periodLabel")}
      className="mt-6 flex gap-1 rounded-xl bg-secondary p-1"
    >
      {ranges.map((r) => (
        <button
          key={r}
          role="tab"
          aria-selected={r === value}
          onClick={() => onChange(r)}
          // Selected is the brand purple, not the shadcn default of a white
          // card on grey. On this screen the segment is the one control the
          // provider operates, and a near-white pill on a near-white ground
          // does not read as "pressed" at arm's length in daylight — which is
          // where a provider actually uses it.
          className={`flex-1 rounded-lg py-2 font-medium transition-colors ${
            // Four tabs (My Team adds "All time") don't fit a phone at text-sm.
            // At text-xs and font scale 1.0, "This month" needs 64 px in a
            // 60 px tab on a 339 px phone, so the four-tab labels may wrap
            // to two lines instead of overflowing (SVC-525).
            ranges.length > 3 ? "px-1 text-xs leading-tight" : "whitespace-nowrap px-2 text-sm"
          } ${
            r === value
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {rangeMeta(r, t).tab}
        </button>
      ))}
    </div>
  );
}

interface WindowQuery {
  data?: Omit<API_EarningsResponse, "bookings"> & { bookings: EarningsBookingItemWithPro[] };
  isLoading: boolean;
  isError: boolean;
  refetch: () => unknown;
}

/**
 * `showPro` adds "by <name>" to each job row: on for a team SP's Earnings tab,
 * off for a solo SP (every job is theirs) and in the per-Pro view (every job
 * is that Pro's).
 */
export function EarningsWindow({
  range,
  period,
  showPro = false,
  emptyHint,
}: {
  range: EarningsRange;
  period: WindowQuery;
  showPro?: boolean;
  emptyHint?: string;
}) {
  const { t, lang } = useT("provider");
  const active = rangeMeta(range, t);

  return (
    <section className="mt-4" aria-label={t("earnings.windowLabel", { range: active.inline })}>
      <div className="rounded-xl border border-border bg-card p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {active.heading}
        </p>
        {period.isLoading ? (
          <Skeleton className="mt-2 h-7 w-28" />
        ) : period.isError ? (
          <button
            onClick={() => void period.refetch()}
            className="mt-2 flex items-center gap-2 text-sm text-muted-foreground"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-destructive" />
            {t("earnings.windowFailed")}
            <span className="font-medium text-primary">{t("earnings.retry")}</span>
          </button>
        ) : (
          <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
            {formatRupees(period.data?.total_payout ?? 0, lang)}
          </p>
        )}
      </div>

      {/* The per-day chart (SVC-260), above the list because it is the summary
          the list details. Two components rather than one: seven labelled bars
          and thirty-one unlabelled ones are different problems, and the month's
          answer — tap a bar to name the day — would be pointless clutter on a
          week whose axis already says M T W T F S S.

          Both hide only on a window with no completed work, and neither
          renders on "today", where one day is one bar and the row says more. */}
      {!period.isLoading && !period.isError && period.data && range === "week" && (
        <WeekEarningsChart bookings={period.data.bookings} />
      )}
      {!period.isLoading && !period.isError && period.data && range === "month" && (
        <MonthEarningsChart bookings={period.data.bookings} />
      )}

      {period.isLoading ? (
        <div className="mt-3 space-y-2">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : period.isError ? null : period.data && period.data.bookings.length > 0 ? (
        <div className="mt-3 overflow-hidden rounded-xl border border-border bg-card">
          {period.data.bookings.map((job, i) => (
            <EarningRow key={job.booking_id} job={job} divided={i > 0} showPro={showPro} />
          ))}
        </div>
      ) : (
        // Copy, not a bare empty box. ₹0 above an empty list with nothing said
        // reads as a failed fetch; saying it plainly is the difference between
        // "you have earned nothing yet" and "something went wrong".
        <div className="mt-3 flex flex-col items-center gap-2 rounded-xl border border-dashed border-border py-10 text-center">
          <Receipt className="h-6 w-6 text-muted-foreground" />
          <p className="text-sm font-medium text-foreground">{active.empty}</p>
          <p className="px-8 text-xs text-muted-foreground">
            {emptyHint ?? t("earnings.emptyHint")}
          </p>
        </div>
      )}
    </section>
  );
}

/**
 * One completed job.
 *
 * The tip column is reserved whether or not there is a tip. Rows that grow a
 * second line only when tipped go ragged down the list, and the eye reads the
 * ragged ones as the important ones — backwards, since the base payout is the
 * same money either way.
 *
 * `payout_amount` already includes the tip (the backend sums `provider_payout +
 * tip_amount`), so the tip line annotates the figure above it rather than adding
 * to it — hence "incl.".
 */
function EarningRow({
  job,
  divided,
  showPro,
}: {
  job: EarningsBookingItemWithPro;
  divided: boolean;
  showPro: boolean;
}) {
  const { t, lang } = useT("provider");
  const tip = job.tip_amount ?? 0;
  const state = payoutState(job.payment_method, job.settlement_status, t);

  return (
    <div className={`flex items-start gap-3 p-3.5 ${divided ? "border-t border-border" : ""}`}>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">{job.service_name}</p>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">
          {formatCompletedAt(job.completed_at, lang)}
        </p>
        {(state || showPro) && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {/* Where this job's money is (SVC-303). Absent on bookings from
                before these columns existed — an unlabelled row beats a
                guessed label on a screen about money. */}
            {state && (
              <span
                className={`inline-block rounded px-1.5 py-0.5 text-xs font-semibold uppercase tracking-wide ${state.className}`}
              >
                {state.label}
              </span>
            )}
            {/* Who did it (SVC-323), beside where the money is: the two facts
                a team SP settles a job on. */}
            {showPro && (
              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                {proLabel(job.professional, t)}
              </span>
            )}
          </div>
        )}
      </div>
      <div className="shrink-0 text-right">
        <p className="text-sm font-semibold tabular-nums text-foreground">
          {formatRupees(job.payout_amount, lang)}
        </p>
        {/* Reserved either way — see the note above. */}
        <p className="mt-0.5 text-xs tabular-nums text-success">
          {tip > 0 ? t("earnings.tipIncluded", { amount: formatRupees(tip, lang) }) : " "}
        </p>
      </div>
    </div>
  );
}

/**
 * "14 Sept, 4:30 pm" — the day matters inside a month window, the year never
 * does. English stays en-IN as it always was; hi/mr go through format.ts for
 * their month names with Latin digits.
 */
function formatCompletedAt(iso: string, lang: AppLanguage = "en"): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const options = {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  } as const;
  return lang === "en" ? date.toLocaleString("en-IN", options) : formatDate(date, options, lang);
}
