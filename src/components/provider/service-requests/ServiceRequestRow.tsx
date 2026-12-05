/**
 * One request on the SP's tracker (SVC-439), by status:
 *
 * - PENDING: when it was submitted + the review promise. No action.
 * - APPROVED: "Added to your services" + "Set your price" (its Prices panel),
 *   hidden once that service has been switched off.
 * - REJECTED_WITH_RECOMMENDATION: the suggestion + "Use this instead" (hidden if
 *   the suggested service is switched off) and "Dismiss". Once adopted it reads
 *   "You added <name>" and sits in Archived.
 * - REJECTED_WITH_REASON: the admin's reason + "Dismiss".
 *
 * Dismiss shows only on the two reject rows (Jira 14999, decision 7); approved
 * rows stay as history. A dismissed row that isn't archived yet says when it
 * moves to Archived (SVC-508); the backend still decides when it does.
 */
import { forwardRef } from "react";
import { Link } from "@tanstack/react-router";
import { differenceInCalendarDays } from "date-fns";
import type { API_SpServiceRequestListItem } from "@/hooks/useApi";
import { useT } from "@/i18n/LanguageProvider";

type Row = API_SpServiceRequestListItem;

const ACTION =
  "inline-flex min-h-9 items-center rounded-md px-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50";

export interface ServiceRequestRowProps {
  row: Row;
  highlighted: boolean;
  onDismiss: (id: string) => void;
  onAdopt: (row: Row) => void;
  /** This row's adopt or dismiss is in flight. */
  busy: boolean;
  /** Why the last adopt failed, shown under the row. */
  error: string | null;
  now?: Date;
}

export const ServiceRequestRow = forwardRef<HTMLLIElement, ServiceRequestRowProps>(
  function ServiceRequestRow({ row, highlighted, onDismiss, onAdopt, busy, error, now }, ref) {
    const { t } = useT("provider");
    const status = row.status;
    const rejected = status === "REJECTED_WITH_REASON" || status === "REJECTED_WITH_RECOMMENDATION";
    const canDismiss = rejected && !row.dismissed_at && !row.adopted_at;
    const canAdopt =
      status === "REJECTED_WITH_RECOMMENDATION" &&
      !row.adopted_at &&
      row.recommended_service_active === true;
    const canPrice =
      status === "APPROVED" && !!row.created_service_id && row.created_service_active === true;

    return (
      <li
        ref={ref}
        id={`sr-${row.id}`}
        data-testid={`service-request-${row.id}`}
        className={`rounded-xl border bg-card p-4 transition-shadow ${
          row.archived ? "opacity-60" : ""
        } ${highlighted ? "border-primary ring-2 ring-primary" : "border-border"}`}
      >
        <div className="flex items-start justify-between gap-3">
          <p className="min-w-0 break-words font-semibold text-foreground">{row.proposed_name}</p>
          <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-muted-foreground">
            {t(`serviceRequests.status.${status}`)}
          </span>
        </div>

        <div className="mt-1 text-sm text-muted-foreground">
          {status === "PENDING" && (
            <p>
              {t("serviceRequests.pending", {
                when: submittedWhen(row.created_at, now ?? new Date(), t),
              })}
            </p>
          )}
          {status === "APPROVED" && (
            // The admin may approve under a different name than the SP typed:
            // say what it is called now, as the push does.
            <p>
              {row.created_service_name
                ? t("serviceRequests.approvedAs", { name: row.created_service_name })
                : t("serviceRequests.approved")}
            </p>
          )}
          {status === "REJECTED_WITH_RECOMMENDATION" &&
            (row.adopted_at ? (
              <p>{t("serviceRequests.adopted", { name: row.recommended_service_name ?? "" })}</p>
            ) : (
              <p>{t("serviceRequests.suggests", { name: row.recommended_service_name ?? "" })}</p>
            ))}
          {status === "REJECTED_WITH_REASON" && (
            <p className="whitespace-pre-line break-words">
              {t("serviceRequests.reason", { reason: row.rejection_reason ?? "" })}
            </p>
          )}
        </div>

        {row.dismissed_at && !row.archived && (
          <p className="mt-2 text-xs text-muted-foreground">
            {archiveLabel(row.dismissed_at, now ?? new Date(), t)}
          </p>
        )}

        {(canPrice || canAdopt || canDismiss) && (
          <div className="mt-3 flex flex-wrap gap-2">
            {canPrice && (
              <Link
                to="/provider/profile"
                search={{ pricing: row.created_service_id! }}
                className={`${ACTION} bg-primary text-primary-foreground`}
              >
                {t("serviceRequests.setPrice")}
              </Link>
            )}
            {canAdopt && (
              <button
                type="button"
                disabled={busy}
                onClick={() => onAdopt(row)}
                className={`${ACTION} bg-primary text-primary-foreground`}
              >
                {t("serviceRequests.useInstead")}
              </button>
            )}
            {canDismiss && (
              <button
                type="button"
                disabled={busy}
                onClick={() => onDismiss(row.id)}
                className={`${ACTION} border border-border bg-background text-foreground`}
              >
                {t("serviceRequests.dismiss")}
              </button>
            )}
          </div>
        )}

        {error && (
          <p role="alert" className="mt-2 text-sm text-destructive">
            {error}
          </p>
        )}
      </li>
    );
  },
);

function submittedWhen(
  createdAt: string,
  now: Date,
  t: (key: string, vars?: Record<string, unknown>) => string,
): string {
  const days = differenceInCalendarDays(now, new Date(createdAt));
  if (days <= 0) return t("serviceRequests.submittedToday");
  if (days === 1) return t("serviceRequests.submittedYesterday");
  return t("serviceRequests.submittedDaysAgo", { count: days });
}

/** The backend archives a dismissed row 7 days after `dismissed_at`
 *  (ARCHIVE_AFTER_DISMISS). */
const ARCHIVE_AFTER_DISMISS_DAYS = 7;

/**
 * Whole calendar days until a dismissed row moves to Archived: 7 on the day
 * it was dismissed, never below 0. Calendar days, where the backend uses an
 * exact 7 × 24 h, so the "today" line can show for up to a day before the row
 * moves; the backend's `archived` flag decides, and an archived row shows no
 * label at all.
 */
function daysUntilArchive(dismissedAt: string, now: Date): number {
  const elapsed = differenceInCalendarDays(now, new Date(dismissedAt));
  return Math.max(0, ARCHIVE_AFTER_DISMISS_DAYS - elapsed);
}

function archiveLabel(
  dismissedAt: string,
  now: Date,
  t: (key: string, vars?: Record<string, unknown>) => string,
): string {
  const days = daysUntilArchive(dismissedAt, now);
  if (days === 0) return t("serviceRequests.dismissedArchivesToday");
  return t("serviceRequests.dismissedArchives", { count: days });
}
