/**
 * /status — public incident log (SVC-501).
 *
 * Reuses BlogLayout so the status surface carries the same chrome as
 * /blog and does not need a separate header/footer implementation.
 *
 * TWO STATES
 *   1. All resolved (or empty): a green "All systems normal" banner.
 *      This is the common case at beta scale — the page's value is
 *      being *there* when a visitor looks for it, not the content.
 *   2. At least one open incident: the first open incident's severity
 *      colours a banner at the top so a visitor doesn't have to read
 *      the timeline to know whether anything is wrong right now.
 *
 * NO LIVE METRICS
 * A real monitoring integration (statuspage.io, status API poll) is
 * deliberately out of scope. At current volume a cron'd availability
 * check adds a moving part without changing what a visitor sees — the
 * page is a trust signal, not a dashboard.
 */
import { CheckCircle2, AlertTriangle, Wrench } from "lucide-react";

import { BlogLayout } from "../blog/BlogLayout";
import { allSystemsNormal, INCIDENTS, type Incident, type IncidentSeverity } from "./incidents";

const SEVERITY_META: Record<
  IncidentSeverity,
  { label: string; dotClass: string; icon: typeof AlertTriangle }
> = {
  minor: {
    label: "Minor",
    dotClass: "bg-amber-500",
    icon: AlertTriangle,
  },
  major: {
    label: "Major",
    dotClass: "bg-red-500",
    icon: AlertTriangle,
  },
  maintenance: {
    label: "Maintenance",
    dotClass: "bg-sky-500",
    icon: Wrench,
  },
};

function AllNormalBanner() {
  return (
    <div
      role="status"
      className="flex items-center gap-3 rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-5"
    >
      <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-500" aria-hidden />
      <div>
        <p className="text-sm font-semibold text-foreground">All systems normal</p>
        <p className="mt-1 text-sm text-muted-foreground">
          No open incidents. Updates will appear here when something needs attention.
        </p>
      </div>
    </div>
  );
}

function OpenIncidentBanner({ incident }: { incident: Incident }) {
  const sev = SEVERITY_META[incident.severity];
  const Icon = sev.icon;
  return (
    <div
      role="status"
      className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-5"
    >
      <Icon className="h-6 w-6 shrink-0 text-amber-500" aria-hidden />
      <div className="min-w-0">
        <p className="text-sm font-semibold text-foreground">Investigating: {incident.summary}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {sev.label} · started {incident.dateLabel}
        </p>
      </div>
    </div>
  );
}

function IncidentCard({ incident }: { incident: Incident }) {
  const sev = SEVERITY_META[incident.severity];
  const resolved = Boolean(incident.resolvedAt);
  return (
    <article className="rounded-2xl border border-border bg-card p-6 shadow-sm md:p-7">
      <header className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-foreground">
          <span aria-hidden className={`inline-block h-2 w-2 rounded-full ${sev.dotClass}`} />
          {sev.label}
        </span>
        <span className="text-border">·</span>
        <time dateTime={incident.date}>{incident.dateLabel}</time>
        {resolved && (
          <>
            <span className="text-border">·</span>
            <span className="inline-flex items-center gap-1 text-emerald-500">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
              Resolved {incident.resolvedAtLabel}
            </span>
          </>
        )}
      </header>
      <h2 className="mt-3 text-xl font-semibold text-foreground md:text-2xl">{incident.summary}</h2>
      <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-muted-foreground md:text-base">
        {incident.body}
      </p>
      {incident.affectsComponents.length > 0 && (
        <p className="mt-5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span className="font-semibold uppercase tracking-wider text-foreground">Affected</span>
          {incident.affectsComponents.map((c) => (
            <span
              key={c}
              className="rounded-full border border-border bg-muted/40 px-2.5 py-1 text-foreground"
            >
              {c}
            </span>
          ))}
        </p>
      )}
    </article>
  );
}

export function StatusPage() {
  const normal = allSystemsNormal();
  const firstOpen = INCIDENTS.find((i) => !i.resolvedAt);

  return (
    <BlogLayout>
      <section className="mx-auto max-w-3xl px-6 py-14 md:py-20">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">EazyServ</p>
        <h1 className="mt-4 text-4xl font-extrabold tracking-[-0.02em] text-foreground md:text-5xl">
          System status
        </h1>
        <p className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground">
          What's working and what isn't. We post here when something is wrong, even if it's not a
          full outage — fewer surprises for you, fewer support messages for us.
        </p>

        <div className="mt-10">
          {normal || !firstOpen ? <AllNormalBanner /> : <OpenIncidentBanner incident={firstOpen} />}
        </div>

        {INCIDENTS.length > 0 && (
          <div className="mt-14">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Recent incidents
            </h2>
            <ul className="mt-5 space-y-5">
              {INCIDENTS.map((incident) => (
                <li key={incident.id}>
                  <IncidentCard incident={incident} />
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </BlogLayout>
  );
}
