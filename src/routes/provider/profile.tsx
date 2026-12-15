import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { z } from "zod";
import { useState } from "react";
import { Mail, MapPin, Users, WalletCards } from "lucide-react";
import { ListRow } from "@/components/ListRow";
import { ListGroup, Section, Sections } from "@/components/Section";
import { EmailSheet } from "@/components/provider/EmailSheet";
import { BackButton } from "@/components/BackButton";
import { DeleteAccountButton } from "@/components/DeleteAccountButton";
import { LogoutButton } from "@/components/LogoutButton";
import { NotificationsRow } from "@/components/NotificationsRow";
import { LanguageRow } from "@/components/language/LanguageRow";
import { useT } from "@/i18n/LanguageProvider";
import { useAuth } from "@/lib/auth-context";
import { BusinessSection } from "@/components/provider/BusinessSection";
import { ProfileHero } from "@/components/provider/ProfileHero";
import { ReferralCard } from "@/components/provider/ReferralCard";
import { ServicesPicker } from "@/components/provider/ServicesPicker";
import { useProviderProfile } from "@/hooks/useApi";
import { useTeam } from "@/hooks/useTeam";
import { displayVersion } from "@/lib/version";

// SVC-487: a "variant_added" push tap lands here with the service to price
// and its new option, and the services list below opens that service's Prices
// panel on the option's row. Both cleared once handled, so Back or a reload
// doesn't open it again.
const searchSchema = z.object({
  pricing: z.string().optional(),
  variant: z.string().optional(),
});

export const Route = createFileRoute("/provider/profile")({
  validateSearch: searchSchema,
  component: ProviderProfilePage,
});

function ProviderProfilePage() {
  const { user } = useAuth();
  const { data: profile } = useProviderProfile();
  const { data: team } = useTeam();
  const teamSize = team?.filter((member) => !member.is_self).length ?? 0;
  const { t } = useT("provider");
  const { pricing, variant } = useSearch({ from: "/provider/profile" });
  const navigate = useNavigate();
  const [emailOpen, setEmailOpen] = useState(false);
  // Brand + version, the same in every language — built here rather than as
  // JSX text so the no-literal-string rule has nothing to translate (SVC-376).
  const versionLabel = `EazyServ · v${displayVersion()}`;

  return (
    <div className="min-h-screen p-6 pb-24">
      {/* The one provider screen that gains an arrow in SVC-273, because it is
          the one that stops being a tab. Reached from the Home header avatar,
          which is a normal push — so unlike Jobs and Earnings there is real
          history to pop, and BackButton returns the provider to wherever they
          actually came from. It also agrees with the hardware button, which is
          the whole point of SVC-278. */}
      <div className="flex items-center gap-3">
        <BackButton fallbackTo="/provider" />
        <h1 className="text-xl font-semibold text-foreground">{t("profile.title")}</h1>
      </div>

      {/* SVC-494: profile hero — photo + name + rating + jobs completed. The
          first thing a provider sees of themselves as the platform sees them,
          where before the screen opened on a form. Null-safe on every field;
          the pre-first-job case hides the rating cluster entirely. */}
      <ProfileHero name={user?.name} />

      {/* SVC-549: the shared Sections / Section / ListRow replace this
          screen's own Section and hand-rolled rows. 24 px between sections,
          Title-step headings, rows grouped on one card per section. */}
      <Sections className="mt-6">
        {/* ── Your identity ───────────────────────────────────────────── */}
        <Section title={t("profile.sectionIdentity")}>
          {/* The business the provider trades as, editable after onboarding
              (SVC-337). Inside the identity section rather than up top so
              the hero stays the first thing and this becomes the editable
              detail under it. Waits for the profile so it never flashes "Add
              your business name" at a provider who has one.

              BusinessSection ships with its own `mt-4` (legacy layout). The
              `[&>div]:mt-0` wrapper scrubs that so section spacing stays
              consistent — same technique used by the Phase-2 home cards. */}
          {profile && (
            <div className="[&>div]:mt-0">
              <BusinessSection profile={profile} />
            </div>
          )}
        </Section>

        {/* ── Where money and jobs go ─────────────────────────────────── */}
        <Section title={t("profile.sectionMoney")} list>
          {/* Payout method summary → the SVC-148 edit screen. Shows the
              active method's label inline so the common case (checking where
              the money goes) needs no tap. */}
          <ListRow
            to="/provider/payout"
            icon={WalletCards}
            label={t("profile.payout")}
            caption={
              profile?.payout_set
                ? (profile.payout_display ??
                  (profile.payout_method === "bank"
                    ? t("payout.onFileBank")
                    : t("payout.onFileUpi")))
                : t("profile.payoutNone")
            }
          />

          {/* Service location (SVC-279). Sits with the payout row because
              both report *readiness* — a provider missing either one earns
              nothing, and neither failure announces itself. A missing service
              area is the quieter of the two: the dispatch geo-fence simply
              never matches them. */}
          <ListRow
            to="/provider/location"
            icon={MapPin}
            label={t("profile.location")}
            caption={
              profile?.service_area_lat != null && profile?.service_area_lng != null
                ? t("profile.locationWithin", { km: profile.service_area_radius_km ?? 10 })
                : t("profile.locationNone")
            }
          />
        </Section>

        {/* ── Your work ───────────────────────────────────────────────── */}
        <Section title={t("profile.sectionWork")}>
          {/* My Team (SVC-321). Here and not on Home: almost every SP works
              alone and never invites anyone, so it stays one tap deep. A
              group of one: ServicesPicker below brings its own card. */}
          <ListGroup>
            <ListRow
              to="/provider/team"
              icon={Users}
              label={t("profile.team")}
              caption={
                teamSize > 0 ? t("profile.teamCount", { count: teamSize }) : t("profile.teamNone")
              }
            />
          </ListGroup>

          {/* Services picker carries its own heading + list; dropping it in
              the work section groups the two things that shape "what this
              provider does" together. SVC-487: `variant_added` push lands
              here with pricing + variant params and opens the matching
              Prices panel; props are cleared once handled so Back / reload
              doesn't re-open it. */}
          <ServicesPicker
            requestServiceEntry
            kycStatus={profile?.kyc_status}
            openPricingFor={pricing}
            openPricingVariant={variant}
            onPricingHandled={() =>
              void navigate({ to: "/provider/profile", search: {}, replace: true })
            }
          />
        </Section>

        {/* ── Settings ────────────────────────────────────────────────── */}
        <Section title={t("profile.sectionSettings")}>
          <ListGroup>
            {/* Email (SVC-486): where commission-change notices go, besides
                push. Change or clear it here; the home nudge only adds one. */}
            <ListRow
              onClick={() => setEmailOpen(true)}
              icon={Mail}
              label={t("profile.email")}
              caption={user?.email || t("profile.emailNone")}
            />

            {/* The only way back from a declined notification prompt. The
                row has existed since SVC-67 but was mounted solely on the
                consumer profile, and `__root.tsx` bounces a provider off
                every non-provider route — so the one persona that depends
                on push had no route to the control that restores it. Android
                prompts once; after that the OS settings were the only
                recovery, with nothing in the app saying so. */}
            <NotificationsRow />

            {/* SVC-375: the SP's language. Only while i18n_enabled, so with
                the switch off the group is exactly as before. */}
            {user?.i18n_enabled === true && <LanguageRow />}
          </ListGroup>
          {/* Outside the group, so its dividers only ever see rows. */}
          <EmailSheet open={emailOpen} onOpenChange={setEmailOpen} />
        </Section>

        {/* ── Referral card ───────────────────────────────────────────── */}
        {/* SVC-494: invite-a-friend. Backend code generator is a
            recommendation in the PR body; this ships a stable placeholder
            derived from the user id so the surface is live and the swap-in
            is one component away. The wrapper scrubs the card's own `mt-4`
            so the gap is the sections' 24 px. */}
        <div className="[&>div]:mt-0">
          <ReferralCard userId={user?.id ?? null} />
        </div>

        {/* ── Account ─────────────────────────────────────────────────── */}
        <Section title={t("profile.sectionAccount")}>
          {/* Sign out (SVC-269). Bottom of the screen, matching the consumer
              profile — signing out should not be the first thing a thumb
              lands on.

              `isOnline` makes this more than a button. Nothing else clears
              `is_online` on the way out, and the booking broadcast filters
              on that flag alone, so a signed-out provider would keep being
              matched to jobs they can no longer receive. */}
          <LogoutButton isOnline={profile?.is_online ?? false} />

          {/* SVC-367. No go-offline step: the delete itself sets is_online
              false, and a refusal changes nothing. */}
          <DeleteAccountButton persona="provider" />
        </Section>
      </Sections>

      {/* Running bundle version, same as the consumer profile. Doubles as a
          live check that the release pipeline (SVC-227.2) landed the intended
          bundle — worth having on the provider surface too, since providers
          are the ones we ask "which version are you on?" when a job goes
          missing. */}
      <p className="pb-6 pt-6 text-center text-xs text-muted-foreground">{versionLabel}</p>
    </div>
  );
}
