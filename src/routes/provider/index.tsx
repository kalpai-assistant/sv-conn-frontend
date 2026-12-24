import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  BellOff,
  CheckCircle2,
  ChevronRight,
  Circle,
  Clock,
  XCircle,
} from "lucide-react";
import { InstallSheet } from "@/components/InstallSheet";
import { ToneBanner } from "@/components/ToneBanner";
import { enablePushNotifications, getPushPermission, type PushPermission } from "@/lib/fcm";
import { useInstallState } from "@/lib/install";
import { ProviderHomeHero } from "@/components/provider/ProviderHomeHero";
import { WorkStatusCard } from "@/components/WorkStatusCard";
import { LiveJobs } from "@/components/provider/LiveJobs";
import { EarningsRow } from "@/components/provider/EarningsRow";
import { EmailNudge } from "@/components/provider/EmailNudge";
import { EmailSheet } from "@/components/provider/EmailSheet";
import { useEmailNudge } from "@/components/provider/useEmailNudge";
import { NeedsAttention, type Nudge } from "@/components/provider/NeedsAttention";
import { useBookings } from "@/hooks/useApi";
import { useAuth } from "@/lib/auth-context";
import { useProviderProfile, useProviderServices } from "@/hooks/useApi";
import { useSpWorkStatus } from "@/hooks/useWorkStatus";
import type { KycStatus } from "@/hooks/useApi";
import type { Translate } from "@/i18n";
import { useT } from "@/i18n/LanguageProvider";

export const Route = createFileRoute("/provider/")({
  component: ProviderHomePage,
});

// The three things the booking broadcast requires of a provider. Failing any one
// of them is completely silent otherwise — which is exactly why "no provider ever
// goes online" (SVC-155) took an investigation to spot rather than being obvious
// from the screen. Each row therefore says what is wrong and where to fix it.
type Readiness = {
  /** Stable across languages: the list key, and what `StatusIcon` branches on. */
  id: "kyc" | "online" | "services";
  label: string;
  done: boolean;
  detail: string;
  reason?: string;
  fix?: { to: string; label: string };
};

// What the KYC row should say. Only "verified" clears the gate; the other three
// each need a different thing from the provider, so they must not collapse into
// one "not verified".
function kycRow(
  status: KycStatus | undefined,
  rejectionReason: string | null | undefined,
  t: Translate,
): Readiness {
  const base = { id: "kyc", label: t("checklist.kycLabel") } as const;
  switch (status) {
    case "verified":
      return { ...base, done: true, detail: t("checklist.kycVerified") };
    case "submitted":
      return { ...base, done: false, detail: t("checklist.kycSubmitted") };
    case "rejected": {
      // The reviewer's own words, in English: quoted, not translated, and tidied
      // the same way as the Pro's (pro-kyc.ts) (SVC-444).
      const reason = rejectionReason?.trim().replace(/\.$/, "");
      return {
        ...base,
        done: false,
        detail: t("checklist.kycRejected"),
        reason: reason ? t("checklist.kycRejectedReason", { reason }) : undefined,
        fix: { to: "/provider/onboarding", label: t("checklist.kycResubmit") },
      };
    }
    default:
      return {
        ...base,
        done: false,
        detail: t("checklist.kycPending"),
        fix: { to: "/provider/onboarding", label: t("checklist.kycFinish") },
      };
  }
}

function ProviderHomePage() {
  const { t } = useT("provider");
  // Name lives on the user, not the provider profile — it is PATCHed to
  // /users/me during onboarding. Only used for the header's initials.
  const { user } = useAuth();
  const { state: installState, promptInstall } = useInstallState();
  const [showInstall, setShowInstall] = useState(false);
  const [pushPermission, setPushPermission] = useState<PushPermission | null>(null);
  // SVC-486's email nudge, counted among Home's nudges (SVC-538). The sheet
  // it opens is mounted on this page, outside NeedsAttention's fold.
  const email = useEmailNudge();
  const [emailOpen, setEmailOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void getPushPermission().then((p) => {
      if (!cancelled) setPushPermission(p);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  const { data: profile, isLoading } = useProviderProfile();
  const { data: serviceIds } = useProviderServices();
  // SVC-508 item 10: the card and the checklist's "online" row read this one
  // value, so they can't disagree. Server truth only; while a write is in
  // flight the card says "Going online…" instead of guessing.
  const work = useSpWorkStatus();

  const isVerified = profile?.kyc_status === "verified";
  const isOnline = work.isOnline;
  const serviceCount = serviceIds?.length ?? 0;

  // The status is written only by the card's buttons (and LogoutButton going
  // offline). No mount effect and no lifecycle write: going online means "I am
  // accepting jobs", not "the app is open" (SVC-155 AC 3).

  const checklist: Readiness[] = [
    kycRow(profile?.kyc_status, profile?.kyc_rejection_reason, t),
    {
      id: "online",
      label: t("checklist.onlineLabel"),
      done: isOnline,
      detail: isOnline ? t("checklist.onlineOn") : t("checklist.onlineOff"),
    },
    {
      id: "services",
      label: t("checklist.servicesLabel"),
      done: serviceCount > 0,
      detail:
        serviceCount > 0
          ? t("checklist.servicesCount", { count: serviceCount })
          : t("checklist.servicesNone"),
      fix:
        serviceCount > 0
          ? undefined
          : { to: "/provider/profile", label: t("checklist.servicesFix") },
    },
  ];

  // KYC and services done. Not "online": see the nudges below (SVC-538).
  const setUp = checklist.every((item) => item.id === "online" || item.done);

  // Work in hand (SVC-274). `refetchOnWindowFocus` is on by default and
  // `useAcceptOffer` already invalidates ["bookings"], so this stays current
  // when a job is accepted or finished without a manual reload.
  const { data: bookings, isLoading: jobsLoading, isError: jobsError } = useBookings();

  // SVC-255 item 3. A provider in an iOS Safari tab passes all three checks
  // above and is still unreachable — Apple grants Web Push only to an installed
  // site — so "You're set up to receive jobs" is, for them, a false
  // reassurance. That is the ticket's original bug wearing a green tick.
  //
  // Surfaced here rather than as a modal after login: the checklist is already
  // the place that explains why work is or isn't arriving, so this belongs in
  // that vocabulary instead of interrupting. It is also deliberately not shown
  // at the go-online toggle — installing signs the provider out on iOS, and
  // dropping their session the instant they ask for work would read as the app
  // breaking. Here they choose the moment.
  const canFixPush =
    pushPermission === "unsupported" &&
    (installState === "can-prompt" ||
      installState === "ios-manual" ||
      installState === "ios-wrong-browser");

  if (isLoading) {
    return (
      <div className="min-h-screen p-6 pb-24">
        {/* SVC-491: the hero renders here too so the greeting + avatar do
            not pop in once the profile lands. The photo is absent until
            then; the initials come from the user, already restored by
            this point. Profile stays reachable via the avatar — it is
            still the only entry point since SVC-273. */}
        <ProviderHomeHero name={user?.name} />
        <p className="mt-4 text-sm text-muted-foreground">{t("home.loading")}</p>
      </div>
    );
  }

  // SVC-538: everything that asks the SP to fix something, in ONE ordered
  // list. The order is the priority (push → location → checklist → email), so
  // a later nudge (a native push-off one, a location one) is one line in its
  // slot. NeedsAttention shows none, one as itself, or 2+ folded into a row.
  //
  // The checklist nudge asks about KYC and services only. Being offline is
  // the status card's job (above), so an SP who is set up and simply offline
  // is not told twice (tracking, SVC-538 Q7). When it shows, its list still
  // has all three rows, online included, as before.
  const nudges = [
    canFixPush && {
      id: "push" as const,
      node: (
        <ToneBanner
          tone="warning"
          icon={BellOff}
          onClick={() => setShowInstall(true)}
          title={t("home.pushTitle")}
          detail={
            installState === "ios-wrong-browser" ? t("home.pushSafari") : t("home.pushInstall")
          }
          trailing={<ChevronRight className="h-5 w-5 text-muted-foreground" aria-hidden />}
        />
      ),
    },
    // (location nudge slot)
    !setUp && {
      id: "checklist" as const,
      node: <ChecklistNudge checklist={checklist} kycStatus={profile?.kyc_status} />,
    },
    email.show && {
      id: "email" as const,
      node: <EmailNudge onAdd={() => setEmailOpen(true)} onNotNow={email.snooze} />,
    },
  ].filter(Boolean) as Nudge[];

  return (
    <div className="min-h-screen p-6 pb-24">
      {/* SVC-491 hero, one row since SVC-538. SVC-273's rule still holds: the
          avatar is the only path into Provider Profile. */}
      <ProviderHomeHero name={user?.name} photoUrl={profile?.profile_photo_url} />

      {/* SVC-508 item 10 replaces SVC-491's pulsing CTA (Tushar's decision):
          a status card whose button names the action, with a confirm before
          going offline. "Go online" stays disabled below "verified": the
          broadcast filters on KYC, so it would promise work that can't come.
          Going offline is always allowed. */}
      <WorkStatusCard
        status={work}
        hint={
          isVerified
            ? undefined
            : isOnline
              ? t("home.unverifiedOnlineHint")
              : t("home.unverifiedHint")
        }
      />

      {/* Work in hand comes before eligibility for more of it (SVC-274). A
          provider mid-job does not need three green ticks telling them they
          qualify — they need the address they are driving to. */}
      <LiveJobs jobs={bookings ?? []} isLoading={jobsLoading} isError={jobsError} />

      {/* Earnings, under the work (SVC-275). Below LiveJobs because the job in
          hand outranks the money already banked. One figure only — see
          EarningsRow. */}
      <EarningsRow />

      {/* SVC-538: the nudges, last. Toggle → job → money first; then what
          needs fixing. No row at all when nothing does (SVC-491's "Account
          health ✓" row is gone: all done means nothing to say). */}
      <NeedsAttention nudges={nudges} />

      {/* Sheets the nudges open. Mounted here, outside NeedsAttention's fold,
          so they open whatever it shows and stay open if it folds. The email
          sheet also stays mounted after a save hides the email nudge, so it
          can close. */}
      <InstallSheet
        open={showInstall}
        onOpenChange={setShowInstall}
        state={installState}
        onInstall={async () => {
          if (await promptInstall()) {
            setShowInstall(false);
            const result = await enablePushNotifications();
            setPushPermission(result.status);
          }
        }}
      />
      <EmailSheet open={emailOpen} onOpenChange={setEmailOpen} />
    </div>
  );
}

// Why the provider isn't getting work (SVC-155), as one of Home's nudges
// (SVC-538). Today's warning banner and the full readiness list, unfolded:
// a rejected SP sees the reviewer's reason and "Resubmit" with no tap.
function ChecklistNudge({
  checklist,
  kycStatus,
}: {
  checklist: Readiness[];
  kycStatus: KycStatus | undefined;
}) {
  const { t } = useT("provider");

  return (
    <div>
      <ToneBanner
        tone="warning"
        icon={AlertCircle}
        title={t("home.ineligibleTitle")}
        detail={t("home.ineligibleDetail")}
      />

      <ul className="mt-3 space-y-3">
        {checklist.map((item) => (
          <li key={item.id} className="flex items-start gap-3">
            <StatusIcon done={item.done} status={kycStatus} id={item.id} />
            <div className="min-w-0 text-sm">
              <p className="font-medium text-foreground">{item.label}</p>
              <p className="text-muted-foreground">{item.detail}</p>
              {/* Typed by a reviewer, up to 500 characters: an unbroken string
                  must wrap rather than push the page sideways. */}
              {item.reason && (
                <p className="mt-1 text-foreground [overflow-wrap:anywhere]">{item.reason}</p>
              )}
              {item.fix && (
                <Link
                  to={item.fix.to}
                  className="mt-1 inline-flex items-center gap-0.5 font-medium text-primary"
                >
                  {item.fix.label}
                  <ChevronRight className="h-4 w-4" />
                </Link>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

// "Under review" and "rejected" are both incomplete, but they mean opposite things
// to the provider — one is waiting on us, the other is waiting on them.
function StatusIcon({
  done,
  status,
  id,
}: {
  done: boolean;
  status: KycStatus | undefined;
  id: Readiness["id"];
}) {
  if (done) return <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" />;
  if (id === "kyc" && status === "submitted") {
    return <Clock className="mt-0.5 h-5 w-5 shrink-0 text-warning" />;
  }
  if (id === "kyc" && status === "rejected") {
    return <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />;
  }
  return <Circle className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" />;
}
