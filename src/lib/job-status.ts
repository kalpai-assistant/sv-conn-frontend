/**
 * What a provider's job is called, and what colour it wears (SVC-296, SVC-274).
 *
 * Lived inside the Jobs page until Home needed the same vocabulary. A second
 * copy would have drifted — the same divergence SVC-287 had to undo when two
 * address sheets disagreed about a tick versus a badge, and one screen drew a
 * pin where the other drew a house.
 *
 * One tone map serves customer, SP and Pro (SVC-522), so a status wears the
 * same colour on both sides of the app. `<StatusPill>` is the only place that
 * draws it.
 */
import type { Booking, BookingStatus } from "@/lib/mock-data";
import { englishT, type Translate } from "@/i18n";
import { formatDate, formatTime } from "@/i18n/format";
import type { AppLanguage } from "@/i18n/languages";

/**
 * A job the provider still has work to do on.
 *
 * REQUESTED is deliberately absent: an unaccepted booking belongs to the
 * broadcast, not to this provider, and `GET /bookings/` only returns rows
 * already assigned to them anyway.
 */
export const activeStatuses: BookingStatus[] = ["ACCEPTED", "EN_ROUTE", "IN_PROGRESS"];

/**
 * What colour a status wears (SVC-522): five token tones, each readable in
 * light and dark (styles.contrast.test). These replaced two separate pastel
 * palette maps that had no dark twin.
 */
export type StatusTone = "warning" | "primary" | "success" | "destructive" | "muted";

export const statusTone: Record<BookingStatus, StatusTone> = {
  REQUESTED: "warning",
  ACCEPTED: "primary",
  EN_ROUTE: "primary",
  IN_PROGRESS: "primary",
  COMPLETED: "success",
  CANCELLED: "destructive",
  EXPIRED: "muted",
};

const toneClass: Record<StatusTone, string> = {
  warning: "bg-warning/10 text-warning",
  primary: "bg-primary/10 text-primary",
  success: "bg-success/10 text-success",
  destructive: "bg-destructive/10 text-destructive",
  muted: "bg-muted text-muted-foreground",
};

/**
 * Whether `status` is one of `map`'s own keys. An own-property check, not
 * `in` or a bare lookup, so "constructor" or "toString" doesn't find
 * Object.prototype's function.
 */
export function hasStatus(map: object, status: string): boolean {
  return Object.prototype.hasOwnProperty.call(map, status);
}

/** A status the app doesn't know yet wears muted. */
export function statusPillClass(status: string): string {
  return toneClass[hasStatus(statusTone, status) ? statusTone[status as BookingStatus] : "muted"];
}

export const statusLabel: Partial<Record<BookingStatus, string>> = {
  ACCEPTED: "Accepted",
  EN_ROUTE: "On the way",
  IN_PROGRESS: "In progress",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  EXPIRED: "Expired",
};

/**
 * The same labels as a team Pro reads them (SVC-322). "Accepted" is the SP's
 * word — the SP accepted the job, then gave it to the Pro — so to the Pro it
 * is a job assigned to them. Everything after reads the same to both.
 */
export const proStatusLabel: Partial<Record<BookingStatus, string>> = {
  ...statusLabel,
  ACCEPTED: "Assigned to you",
};

/**
 * A status in words, in the screen's language (SVC-375). `pro` reads ACCEPTED
 * as a team Pro does — "Assigned to you", see `proStatusLabel`. An unknown
 * status renders as itself, as the maps' `?? status` fallbacks always did.
 *
 * The English maps above stay for the SP's own screens until SVC-376 moves
 * them; `jobStatus.*` in en/common.json must say the same (job-status.test).
 */
export function statusText(
  status: string,
  t: Translate = englishT(),
  { pro = false }: { pro?: boolean } = {},
): string {
  if (!(status in statusLabel)) return status;
  return t(`jobStatus.${pro && status === "ACCEPTED" ? "ASSIGNED" : status}`);
}

export function isActive(job: Booking): boolean {
  return activeStatuses.includes(job.status as BookingStatus);
}

/**
 * When a finished job actually finished (SVC-296).
 *
 * The terminal transition, not `scheduledAt` — a job cancelled three days after
 * it was booked is filed under the day it ended, which is what a provider
 * looking back is trying to find. Falls back to the booking date when the
 * history is missing rather than rendering an empty cell.
 */
export function endedAt(job: Booking, lang: AppLanguage = "en"): string {
  const terminal = [...(job.statusHistory ?? [])]
    .reverse()
    .find((entry) => !activeStatuses.includes(entry.status));
  const when = terminal?.at ?? job.createdAt ?? job.scheduledAt;
  if (!when) return "";
  return formatDate(when, { day: "numeric", month: "short", year: "numeric" }, lang);
}

/** When a job is due, in words, and whether that is "Late by …". */
export interface Due {
  text: string;
  late: boolean;
}

/**
 * How soon a job is due, in words (SVC-274).
 *
 * "Accepted" says nothing about urgency — in twenty minutes, or tomorrow? A
 * relative time is what turns a set of equal rows into an ordered queue.
 *
 * Deliberately coarse. A provider deciding what to do next needs "soon" versus
 * "later", not a countdown, and a ticking number on a list is noise. From five
 * minutes past a booked slot it says "Late by …" instead (SVC-557; see
 * `lateBy`).
 *
 * `late` comes with the text so a screen colours what it says: never work it
 * out again, or from the translated words. `text` is "" when there is no time.
 */
export function dueIn(
  job: Booking,
  now: Date = new Date(),
  t: Translate = englishT(),
  lang: AppLanguage = "en",
): Due {
  const onTime = (text: string): Due => ({ text, late: false });
  const when = job.scheduledAt;
  if (!when) return onTime("");
  const at = new Date(when);
  if (Number.isNaN(at.getTime())) return onTime("");

  const late = lateBy(job, now.getTime() - at.getTime(), t);
  if (late) return { text: late, late: true };

  const minutes = Math.round((at.getTime() - now.getTime()) / 60_000);
  if (minutes <= 0) return onTime(t("due.now"));
  if (minutes < 60) return onTime(t("due.inMinutes", { count: minutes }));

  const sameDay = at.toDateString() === now.toDateString();
  const clock = formatTime(at, { hour: "numeric", minute: "2-digit" }, lang);
  if (sameDay) return onTime(clock);

  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (at.toDateString() === tomorrow.toDateString()) {
    return onTime(t("due.tomorrow", { time: clock }));
  }

  return onTime(formatDate(at, { day: "numeric", month: "short" }, lang));
}

/**
 * "Late by 25 min", or null when the job isn't late (Tushar, 2026-12-28):
 *
 * - only with a slot the customer chose. A "book now" job carries its booking
 *   time, so nearly every one would be late;
 * - only before the work starts. In progress, the Pro is already there.
 *
 * Every unit rounds down, so it never overstates the delay.
 */
function lateBy(job: Booking, pastMs: number, t: Translate): string | null {
  if (!job.hasSlot || (job.status !== "ACCEPTED" && job.status !== "EN_ROUTE")) return null;
  const minutes = Math.floor(pastMs / 60_000);
  if (minutes < 5) return null;
  if (minutes < 60) return t("due.lateMinutes", { count: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t("due.lateHours", { count: hours });
  return t("due.lateDays", { count: Math.floor(hours / 24) });
}

/**
 * The job a provider is actually working on, if any.
 *
 * The statuses are a pipeline, not a set of categories — ACCEPTED means "not
 * started", EN_ROUTE "travelling", IN_PROGRESS "at the door". Only one job can
 * honestly be the current one, and it is the furthest along: a provider in
 * progress somewhere is not simultaneously on their way elsewhere.
 *
 * Returns null when nothing is live, which is the case Home renders its quiet
 * empty row for.
 */
const PIPELINE: BookingStatus[] = ["IN_PROGRESS", "EN_ROUTE", "ACCEPTED"];

export function currentJob(jobs: Booking[]): Booking | null {
  for (const status of PIPELINE) {
    const match = jobs.find((job) => job.status === status);
    if (match) return match;
  }
  return null;
}
