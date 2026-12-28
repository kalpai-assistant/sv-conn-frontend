import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  AlertCircle,
  ChevronRight,
  Clock,
  History,
  Loader2,
  MapPin,
  MapPinOff,
  ShoppingBag,
} from "lucide-react";
import { WorkStatusCard } from "@/components/WorkStatusCard";
import { ToneBanner } from "@/components/ToneBanner";
import { Skeleton } from "@/components/ui/skeleton";
import { CurrentJobSkeleton } from "@/components/skeletons/CurrentJobSkeleton";
import { ProHeader } from "@/components/pro/ProHeader";
import { useAuth } from "@/lib/auth-context";
import { useProJobs, useProMe, type ProMe } from "@/hooks/usePro";
import { useProWorkStatus } from "@/hooks/useWorkStatus";
import { currentJob, dueIn, statusText } from "@/lib/job-status";
import { StatusPill } from "@/components/StatusPill";
import { CompleteStep, DoorstepOtpStep, EnRouteStep } from "@/components/provider/JobActions";
import { recheckProLocation, useProLocationStatus } from "@/hooks/useProHeartbeat";
import { askForProLocation, locationNeedsAttention, locationWarning } from "@/lib/pro-location";
import { proKycCopy, proOnlineSwitch } from "@/lib/pro-kyc";
import type { Booking } from "@/lib/mock-data";
import { useT } from "@/i18n/LanguageProvider";

export const Route = createFileRoute("/pro/")({
  component: ProHomePage,
});

// SVC-322 — the Pro's landing screen. Three things, in the order a Pro needs
// them: whether they can be given work at all (KYC, online), the job in hand,
// and a way out to the consumer app, which is the same account.
//
// What is deliberately not here, against Provider Home: no earnings (a team
// Pro's pay goes to their SP, SVC-323), no services checklist (the SP's
// subscriptions decide what work the team gets), and no incoming-request card
// (the SP accepts a job and picks the Pro; the Pro is told by the "assigned"
// push).
function ProHomePage() {
  const { user } = useAuth();
  const { data: me } = useProMe(user?.id, true, { pollUntilVerified: true });
  const { data, isLoading: jobsLoading, isError: jobsError } = useProJobs("active");
  const jobs = data?.jobs ?? [];
  const { t } = useT("pro");

  return (
    <div className="min-h-screen p-6 pb-24">
      <ProHeader
        title={t("home.title")}
        name={user?.name}
        photoUrl={me?.profile_photo_url}
        team={me?.service_provider}
      />

      {me ? <OnlineCard me={me} /> : <Skeleton className="mt-6 h-20 w-full" />}
      {me?.is_online && <LocationBanner />}
      {me && <KycCard me={me} />}

      <CurrentJob jobs={jobs} isLoading={jobsLoading} isError={jobsError} />

      {/* The same account is a customer account too. A link, not a switcher:
          the gate lands a Pro here once per sign-in and then leaves them be,
          so "/" stays the consumer app for as long as they are in it. */}
      <Link
        to="/"
        className="mt-8 flex items-center gap-3 rounded-xl border border-border bg-card p-3 pressable hover:bg-accent"
      >
        <ShoppingBag className="h-5 w-5 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-foreground">{t("home.bookService")}</span>
          <span className="block text-xs text-muted-foreground">{t("home.bookServiceDetail")}</span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
      </Link>
    </div>
  );
}

/**
 * The status card, shared with SP Home (SVC-508 item 10, replacing the Switch
 * by Tushar's decision). An unverified Pro can switch off but not on; the
 * rule and why are in `proOnlineSwitch`, whose copy is the card's hint until
 * they're verified.
 */
function OnlineCard({ me }: { me: ProMe }) {
  const { t } = useT("pro");
  const work = useProWorkStatus(me);
  const isVerified = me.kyc_status === "verified";
  const { detail } = proOnlineSwitch({ isOnline: me.is_online, isVerified }, t);
  return <WorkStatusCard status={work} hint={isVerified ? undefined : detail} />;
}

function KycCard({ me }: { me: ProMe }) {
  const { t } = useT("pro");
  const copy = proKycCopy(me, t);
  if (!copy) return null;
  const waiting = me.kyc_status === "submitted";
  return (
    <ToneBanner
      tone={waiting ? "warning" : "destructive"}
      icon={waiting ? Clock : AlertCircle}
      className="mt-4"
      title={copy.title}
      detail={copy.detail}
      trailing={
        // "submitted" is waiting on us; there is nothing for the Pro to do.
        waiting ? undefined : (
          <Link
            to="/pro/kyc"
            className="inline-flex min-h-11 items-center gap-0.5 text-sm font-semibold text-primary"
          >
            {me.kyc_status === "rejected" ? t("home.submitAgain") : t("home.verifyNow")}
            <ChevronRight className="h-4 w-4" aria-hidden />
          </Link>
        )
      }
    />
  );
}

/**
 * "Location is off" while online. A warning, never a block: the Pro stays
 * online and keeps getting jobs (Tushar, 2026-10-08). Only shown once the
 * heartbeat has actually found a problem; a slow first fix says nothing.
 */
function LocationBanner() {
  const status = useProLocationStatus();
  const [asking, setAsking] = useState(false);
  const { t } = useT("pro");
  if (!status || !locationNeedsAttention(status)) return null;
  const { title, detail } = locationWarning(status, t);

  const fix = async () => {
    setAsking(true);
    try {
      await askForProLocation();
      await recheckProLocation();
    } finally {
      setAsking(false);
    }
  };

  return (
    <ToneBanner
      tone="warning"
      icon={MapPinOff}
      className="mt-4"
      title={title}
      detail={detail}
      trailing={
        // After a denial Android will not ask again; only Settings undoes it.
        status === "denied" ? undefined : (
          <button
            type="button"
            onClick={fix}
            disabled={asking}
            className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary disabled:opacity-60"
          >
            {asking && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            {t("home.turnOnLocation")}
          </button>
        )
      }
    />
  );
}

/**
 * The job in hand, or a quiet idle row. Same shape as Provider Home's LiveJobs
 * (one current card, the rest queued) and the same `currentJob` choice of which
 * job that is — but it links into the Pro app and carries no payout.
 */
function CurrentJob({
  jobs,
  isLoading,
  isError,
}: {
  jobs: Booking[];
  isLoading: boolean;
  isError: boolean;
}) {
  const current = currentJob(jobs);
  const queued = jobs.filter((job) => job.id !== current?.id);
  const { t, lang } = useT("pro");
  const { t: tc } = useT();

  if (isLoading) return <CurrentJobSkeleton />;

  // A failed fetch must not claim there is no work: a Pro who believes it
  // stops looking.
  if (isError) {
    return (
      <Link
        to="/pro/jobs"
        className="pressable mt-6 flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-4"
      >
        <span className="text-sm text-muted-foreground">{t("home.loadFailed")}</span>
        <span className="flex shrink-0 items-center gap-0.5 text-sm font-medium text-primary">
          {t("home.openJobs")}
          <ChevronRight className="h-4 w-4" />
        </span>
      </Link>
    );
  }

  if (!current) {
    return (
      <Link
        to="/pro/jobs"
        className="mt-6 flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-4 pressable hover:bg-accent"
      >
        <span className="flex items-center gap-2 text-sm text-muted-foreground">
          <History className="h-4 w-4 shrink-0" />
          {t("home.noJob")}
        </span>
        <span className="flex shrink-0 items-center gap-0.5 text-sm font-medium text-primary">
          {t("home.viewPast")}
          <ChevronRight className="h-4 w-4" />
        </span>
      </Link>
    );
  }

  const due = dueIn(current, undefined, tc, lang);

  return (
    <section className="mt-6" aria-label={t("home.yourJob")}>
      <div className="overflow-hidden rounded-xl border border-primary/40 bg-card">
        <div className="flex items-center justify-between gap-3 bg-primary px-4 py-2">
          <span className="text-xs font-semibold text-primary-foreground">
            {statusText(current.status, tc, { pro: true })}
          </span>
        </div>
        <div className="p-4">
          {/* The details link to the job; the next action sits below, outside
              the link, so tapping it never also opens the job. */}
          <Link to="/pro/jobs/$bookingId" params={{ bookingId: current.id }} className="block">
            {/* The slot time is the screen's one display element (SVC-541,
                Spec E1-5): Pro home shows no money, so the time is the number
                that matters. No slot time, no line. */}
            {due.text && (
              <p
                className={`mb-1 text-2xl font-bold ${due.late ? "text-warning" : "text-foreground"}`}
              >
                {due.text}
              </p>
            )}
            <p className="text-sm font-semibold text-foreground">{current.service.name}</p>
            {current.address.full && (
              <span className="mt-2 flex items-start gap-2 rounded-lg bg-secondary/60 p-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <span className="min-w-0 flex-1 text-xs leading-relaxed text-foreground">
                  {current.address.full}
                </span>
              </span>
            )}
            <span className="mt-2 flex items-center justify-end gap-0.5 text-sm font-medium text-primary">
              {t("home.openJob")}
              <ChevronRight className="h-4 w-4" />
            </span>
          </Link>
          <div className="mt-3">
            <NextAction job={current} />
          </div>
        </div>
      </div>

      {queued.length > 0 && (
        <>
          <p className="mt-4 text-xs font-medium text-muted-foreground">{t("home.nextUp")}</p>
          <div className="mt-1.5 overflow-hidden rounded-xl border border-border bg-card">
            {queued.map((job, i) => {
              const jobDue = dueIn(job, undefined, tc, lang);
              return (
                <Link
                  key={job.id}
                  to="/pro/jobs/$bookingId"
                  params={{ bookingId: job.id }}
                  className={`flex items-center gap-3 p-3 transition-colors hover:bg-accent ${
                    i > 0 ? "border-t border-border" : ""
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">
                      {job.service.name}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                      <StatusPill status={job.status} audience="pro" />
                      {jobDue.text && (
                        <span className={`truncate ${jobDue.late ? "text-warning" : ""}`}>
                          {jobDue.text}
                        </span>
                      )}
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                </Link>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}

/** The next step for the job in hand, as on Provider Home (SVC-274). */
function NextAction({ job }: { job: Booking }) {
  // size="lg" (SVC-541): on Pro home the step is the screen's one next action,
  // so it's the full-width 48 px CTA. EN_ROUTE is the PIN entry, no button.
  if (job.status === "ACCEPTED")
    return <EnRouteStep bookingId={job.id} compact actor="pro" size="lg" />;
  if (job.status === "EN_ROUTE") return <DoorstepOtpStep bookingId={job.id} compact actor="pro" />;
  if (job.status === "IN_PROGRESS")
    return <CompleteStep bookingId={job.id} compact actor="pro" size="lg" />;
  return null;
}
