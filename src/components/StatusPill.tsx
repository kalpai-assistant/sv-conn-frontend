/**
 * A booking's status as a pill, for the customer, the SP or a team Pro
 * (SVC-522).
 *
 * The colour comes from `statusPillClass`, one map for all three. The words
 * depend on who reads them. The customer gets plain sentences ("Professional
 * on the way"); the SP and Pro keep their job vocabulary (`statusText`, where
 * a Pro reads ACCEPTED as "Assigned to you").
 *
 * The raw enum is never printed. `statusText` returns any status it has no
 * label for as itself, REQUESTED included, so a status outside the known set
 * shows "Updating…" here instead, for every audience.
 */
import { useT } from "@/i18n/LanguageProvider";
import { statusLabel, statusPillClass, statusText, statusTone } from "@/lib/job-status";

type Audience = "customer" | "sp" | "pro";

const known = (map: object, status: string) => Object.prototype.hasOwnProperty.call(map, status);

export function StatusPill({ status, audience }: { status: string; audience: Audience }) {
  const { t } = useT("common");

  let label: string;
  if (audience === "customer") {
    label = t(`jobStatus.customer.${known(statusTone, status) ? status : "UNKNOWN"}`);
  } else if (known(statusLabel, status)) {
    label = statusText(status, t, { pro: audience === "pro" });
  } else {
    label = t("jobStatus.customer.UNKNOWN");
  }

  // shrink-0 + nowrap: the customer labels are sentences ("Professional on
  // the way"), and a flex row would otherwise squeeze the pill onto two lines
  // before it truncated the service name beside it.
  return (
    <span
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${statusPillClass(status)}`}
    >
      {label}
    </span>
  );
}
