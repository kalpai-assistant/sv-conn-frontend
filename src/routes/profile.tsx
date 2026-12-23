import { createFileRoute } from "@tanstack/react-router";
import { BackButton } from "@/components/BackButton";
import { useAuth } from "@/lib/auth-context";
import {
  AlertCircle,
  BellRing,
  Briefcase,
  MapPin,
  Users,
  HelpCircle,
  Info,
  Edit,
  Trash2,
  Loader2,
  Save,
  X,
} from "lucide-react";
import { LogoutButton } from "@/components/LogoutButton";
import { DeleteAccountButton } from "@/components/DeleteAccountButton";
import { toast } from "sonner";
import { useAddresses } from "@/hooks/useApi";
import { isTeamPro, useProMe } from "@/hooks/usePro";
import { hasPendingInvite } from "@/lib/invite";
import { useSelectedAddress } from "@/hooks/useSelectedAddress";
import { apiFetch } from "@/lib/api";
import type { components } from "@/types/api";
import { useNavigate } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { AddAddressSheet, type EditingAddress } from "@/components/AddAddressSheet";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { NotificationsRow } from "@/components/NotificationsRow";
import { useServiceAlerts } from "@/hooks/useServiceAlerts";
import { LanguageRow } from "@/components/language/LanguageRow";
import { ListRow } from "@/components/ListRow";
import { Section, Sections } from "@/components/Section";
import { useT } from "@/i18n/LanguageProvider";
import { displayVersion } from "@/lib/version";

export const Route = createFileRoute("/profile")({
  head: () => ({
    meta: [
      { title: "Profile — EazyServ" },
      { name: "description", content: "Manage your EazyServ profile." },
    ],
  }),
  component: ProfilePage,
});

/**
 * First letter only.
 *
 * The CSS `capitalize` class cannot be used for this string: it capitalises
 * every word, turning "2 saved · home in use" into "2 Saved · Home In Use".
 * Only the label is a proper noun here.
 */
function capitalise(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

function ProfilePage() {
  const { user, login, updateUser } = useAuth();
  // SVC-535: the grouped rows' labels. English on this customer route while
  // I18N_MODE is off; the keys exist in en, hi and mr.
  const { t } = useT();
  // SVC-484: the count on the Service alerts row.
  const { data: serviceAlerts } = useServiceAlerts(!!user);
  const {
    data: savedAddresses,
    isLoading: isAddressesLoading,
    isError: isAddressesError,
  } = useAddresses();
  // Which address is actually in use. Read from the same hook the picker
  // writes to, so this row and the Home location bar cannot disagree.
  const { selected } = useSelectedAddress();
  const addressCount = savedAddresses?.length ?? 0;
  const navigate = useNavigate();
  // SVC-322: a Pro's account is a consumer account, and this is the screen
  // both apps share. Already cached by the root gate.
  const { data: proMe } = useProMe(user?.id);

  // Enforce setup mode if user name is not set. `!!` coerces the `user && ...`
  // short-circuit result (which is `undefined | boolean`) to a plain boolean so
  // the `disabled=` prop below stays `boolean | undefined`, not `boolean | null`.
  const isSetupMode = !!(user && !user.name);
  const [isEditing, setIsEditing] = useState(isSetupMode);

  const [editName, setEditName] = useState(user?.name || "");
  const [editEmail, setEditEmail] = useState(user?.email || "");
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  // SVC-277: both of these controls rendered and did nothing.

  // Sync state if user arrives late
  useEffect(() => {
    if (user && isSetupMode) {
      setIsEditing(true);
    }
  }, [user, isSetupMode]);

  const handleSave = async () => {
    if (!editName.trim()) {
      setErrorMsg(t("profile.form.nameRequired"));
      return;
    }

    setIsSaving(true);
    setErrorMsg("");
    try {
      const response = await apiFetch<components["schemas"]["UserResponse"]>("/users/me", {
        method: "PATCH",
        body: JSON.stringify({ name: editName.trim(), email: editEmail.trim() || null }),
      });
      updateUser(response);
      setIsEditing(false);
      if (isSetupMode) {
        // Replace: setup is a one-time gate the user has just cleared, so it
        // shouldn't sit under home as somewhere back returns to.
        //
        // Back to /invite if that is what they came for (SVC-322): a new
        // invitee is sent here for their name before they can join, and the
        // name matters — the backend takes the Pro's display name from it at
        // the moment they accept.
        navigate({ to: hasPendingInvite() ? "/invite" : "/", replace: true });
      }
    } catch (e) {
      console.error(e);
      setErrorMsg(t("profile.form.saveFailed"));
    } finally {
      setIsSaving(false);
    }
  };

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-muted-foreground">{t("profile.signedOut")}</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-20">
      <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-card px-4">
        <div className="flex min-w-0 items-center gap-3">
          {/* SVC-273: Profile left the tab bar for the Home avatar, so it needs
              its own way back — reached from the avatar it is a normal push,
              unlike a tab.

              Not in setup mode. A new user is sent here by the root guard until
              they have a name, so an arrow there would offer an escape from
              something they cannot actually skip: they would land on Home and
              be redirected straight back. */}
          {!isSetupMode && <BackButton fallbackTo="/" />}
          <h1 className="truncate text-xl font-semibold text-foreground">
            {isSetupMode ? t("profile.setupTitle") : t("profile.title")}
          </h1>
        </div>
        {!isSetupMode && !isEditing && (
          <button
            onClick={() => setIsEditing(true)}
            aria-label={t("profile.edit")}
            className="p-2 text-primary hover:bg-secondary rounded-full transition-colors"
          >
            <Edit className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
        {isEditing && !isSetupMode && (
          <button
            disabled={isSaving}
            onClick={() => {
              setIsEditing(false);
              setEditName(user.name || "");
              setEditEmail(user.email || "");
            }}
            aria-label={t("profile.cancelEdit")}
            className="p-2 text-muted-foreground hover:bg-secondary rounded-full transition-colors"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* User Info / Edit Form */}
      <div className="flex flex-col gap-4 p-4 border-b border-border/50">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-primary text-xl font-bold text-primary-foreground">
            {(editName || user.name || "U")
              .split(" ")
              .map((n) => n[0])
              .join("")
              .substring(0, 2)}
          </div>
          <div className="flex-1">
            {isEditing ? (
              <div className="flex flex-col gap-3">
                {errorMsg && <p className="text-xs text-destructive">{errorMsg}</p>}
                <div>
                  <label className="text-xs font-medium text-muted-foreground ml-1">
                    {t("profile.form.name")}
                  </label>
                  <input
                    type="text"
                    disabled={isSaving}
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder={t("profile.form.namePlaceholder")}
                    className="w-full mt-1 p-2 bg-secondary rounded-lg border border-border text-sm focus:ring-1 focus:ring-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground ml-1">
                    {t("profile.form.email")}{" "}
                    <span className="text-muted-foreground/60">{t("profile.form.optional")}</span>
                  </label>
                  <input
                    type="email"
                    disabled={isSaving}
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    placeholder={t("profile.form.emailPlaceholder")}
                    className="w-full mt-1 p-2 bg-secondary rounded-lg border border-border text-sm focus:ring-1 focus:ring-primary focus:outline-none"
                  />
                </div>
                <div className="pt-2">
                  <button
                    onClick={handleSave}
                    disabled={isSaving || !editName.trim()}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-2.5 text-sm font-medium text-primary-foreground disabled:opacity-50"
                  >
                    {isSaving ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    {t("profile.form.save")}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <h2 className="text-base font-semibold text-foreground">{user.name}</h2>
                <p className="text-sm text-muted-foreground">{user.phone}</p>
                {user.email && <p className="text-xs text-muted-foreground mt-0.5">{user.email}</p>}
              </>
            )}
          </div>
        </div>
      </div>

      {!isSetupMode && (
        <>
          {/* SVC-535: labelled groups (Account, Work, Help & legal, then an
              unlabelled card for Log out and Delete), every row the one
              56 px `size="fixed"` row. The provider profile shares these
              parts and keeps their defaults. A group whose rows are all
              hidden for this user is not rendered. */}
          <Sections className="px-4 pt-4 pb-4">
            <Section title={t("profile.group.account")} titleVariant="label" list>
              {/* Saved addresses (SVC-287).

                  The list used to be inline here, with Edit and Delete as
                  icon buttons inside every row. That shape produced two of
                  Rohan's findings: the label rendered raw (`home`, not
                  `Home`), and a row crowded with two destructive-adjacent
                  controls could never itself become tappable.

                  It is a screen of its own now. This row carries the count
                  and which address is in use, so the common question is
                  answered without a tap — and it is the one place on Profile
                  that reports the active address, which is what the ticket
                  asked for. */}
              <ListRow
                to="/addresses"
                size="fixed"
                icon={MapPin}
                label={t("profile.addresses")}
                caption={
                  isAddressesLoading
                    ? t("profile.addressesLoading")
                    : isAddressesError
                      ? t("profile.addressesFailed")
                      : addressCount === 0
                        ? t("profile.addressesNone")
                        : selected
                          ? t("profile.addressesCountInUse", {
                              n: addressCount,
                              label: capitalise(selected.label),
                            })
                          : t("profile.addressesCount", { n: addressCount })
                }
              />

              {/* SVC-375: a team Pro's language, here because their avatar
                  opens this screen. Team Pros only, and only while
                  i18n_enabled, so a customer sees no change. The row stays
                  English: /profile is a customer route; the choice applies
                  inside the Pro app. */}
              {isTeamPro(proMe) && user?.i18n_enabled === true && <LanguageRow size="fixed" />}

              {/* SVC-67: the user-gesture entry point for push permission —
                  iOS Safari won't prompt without one. Renders nothing where
                  push isn't supported. */}
              <NotificationsRow size="fixed" />
              {/* SVC-484: the open "Notify me" alerts, a screen of their own
                  like Saved Addresses. Under Notifications: they arrive as
                  pushes. */}
              <ListRow
                to="/service-alerts"
                size="fixed"
                icon={BellRing}
                label={t("profile.serviceAlerts")}
                trailing={
                  <span className="text-sm text-muted-foreground">
                    {serviceAlerts && serviceAlerts.length > 0
                      ? t("profile.serviceAlertsActive", { n: serviceAlerts.length })
                      : serviceAlerts
                        ? t("profile.serviceAlertsNone")
                        : ""}
                  </span>
                }
              />
            </Section>

            {/* Work: at most one row today. A team Pro gets the way back to
                the Pro app; someone on no team (`proMe === null`) the invite
                row; while the Pro lookup is unresolved, neither, and then the
                group is skipped rather than labelling nothing. */}
            {(isTeamPro(proMe) || proMe === null) && (
              <Section title={t("profile.group.work")} titleVariant="label" list>
                {/* The way back into the Pro app (SVC-322). The gate lands a
                    Pro there once per sign-in and then leaves them in
                    whichever app they choose; this row is the consumer
                    side's half of that pair, opposite "Book a service" on Pro
                    Home. Plain since SVC-535 (it was tinted primary): the
                    Work label now sets it apart, and the page has one row
                    style. */}
                {isTeamPro(proMe) && (
                  <ListRow
                    to="/pro"
                    size="fixed"
                    icon={Briefcase}
                    label={t("profile.openPro")}
                    caption={t("profile.openProCaption", {
                      team:
                        proMe.service_provider.business_name?.trim() ||
                        t("profile.openProTeamFallback"),
                    })}
                  />
                )}

                {/* The way onto a team for someone holding an invite code
                    (SVC-322). The SMS link opens /invite directly where App
                    Links work; this is the way in where they don't, or after
                    the SMS is gone. Not shown to a Pro: they are on a team
                    already. */}
                {proMe === null && (
                  <ListRow
                    to="/invite"
                    size="fixed"
                    icon={Users}
                    label={t("profile.invite")}
                    caption={t("profile.inviteCaption")}
                  />
                )}
              </Section>
            )}

            {/* Help & legal. There are no Terms / Privacy / Refund rows on
                Profile: legal is reached through About, so About is this
                group's legal entry (SVC-535 says "whichever exist today").

                SVC-277: these were <button>s with no handler and no
                destination — a chevron promising a screen that did not
                exist. Payment History is deliberately absent rather than
                left dead: there is no such screen yet, and a row that does
                nothing is the exact bug this ticket is about. It comes back
                when it has somewhere to go. */}
            <Section title={t("profile.group.help")} titleVariant="label" list>
              <ListRow to="/support" size="fixed" icon={HelpCircle} label={t("profile.support")} />
              <ListRow to="/about" size="fixed" icon={Info} label={t("profile.about")} />
            </Section>

            {/* Unlabelled last card. Logout is shared with the provider
                profile (SVC-269): this control was consumer-only, and
                `__root.tsx` bounces providers off this route, so providers
                had no way to sign out at all. Delete sits below it (SVC-367),
                last on the screen — both stores require it, but it should
                never be where a thumb lands first. Both are destructive rows
                here (`variant="row"`); the provider keeps the buttons. */}
            <Section list>
              <LogoutButton variant="row" disabled={isEditing} />
              <DeleteAccountButton
                variant="row"
                persona="consumer"
                isTeamPro={isTeamPro(proMe)}
                disabled={isEditing}
              />
            </Section>
          </Sections>

          {/* Small footer with the running JS bundle version. Doubles as a
              live check that the auto-publish release pipeline (SVC-227.2)
              landed the intended bundle on the device. */}
          <p className="pb-6 text-center text-xs text-muted-foreground">
            EazyServ · v{displayVersion()}
          </p>
        </>
      )}
    </div>
  );
}
