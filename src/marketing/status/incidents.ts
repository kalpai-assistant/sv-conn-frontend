/**
 * Manual incident log for /status (SVC-501).
 *
 * Shape is intentionally boring — a static array of plain records. No
 * backend, no RSS, no third-party status vendor. At beta volume, the
 * page being *there* is the signal; a shipped StatusPage with an empty
 * incident list says more about operational maturity than an Atlassian
 * Statuspage subscription with nothing to show.
 *
 * ADDING AN INCIDENT
 *   1. Append a new record to the top of `INCIDENTS`. Keep the array
 *      reverse-chronological so the newest entry is at index 0 and the
 *      page needs no sort at render time.
 *   2. `id` is a URL-safe slug (used as the React key, and reserved for
 *      a future per-incident URL if we ever decide to split them out).
 *   3. `severity` controls the dot colour and the banner wording. Pick
 *      the most conservative one that is still accurate — a "major"
 *      that resolves in 20 minutes reads worse than a "minor" that
 *      resolved cleanly.
 *   4. `resolvedAt` is omitted while an incident is still open. The
 *      StatusPage banner reflects the first open incident, if any.
 *   5. `body` is plain prose. Keep it short and factual: what
 *      happened, when, who was affected, what we did, what we're
 *      doing to prevent a repeat. No marketing language.
 */

export type IncidentSeverity = "minor" | "major" | "maintenance";

export type Incident = {
  id: string;
  date: string;
  dateLabel: string;
  severity: IncidentSeverity;
  summary: string;
  affectsComponents: readonly string[];
  resolvedAt?: string;
  resolvedAtLabel?: string;
  body: string;
};

export const INCIDENTS: readonly Incident[] = [];

/**
 * True when every incident is resolved (or there are none at all) — the
 * page's green banner.
 */
export function allSystemsNormal(incidents: readonly Incident[] = INCIDENTS): boolean {
  return incidents.every((i) => i.resolvedAt);
}
