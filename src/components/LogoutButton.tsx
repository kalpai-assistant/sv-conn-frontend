/**
 * Sign out — shared by the consumer and provider profiles (SVC-269).
 *
 * ## Why this is a component and not markup in two places
 *
 * The button lived only on the consumer profile, and `__root.tsx` redirects a
 * provider off every non-`/provider` route — so the one control that signs a
 * provider out sat on a screen they are structurally forbidden from reaching.
 * A provider could not sign out at all.
 *
 * That is the second control stranded this way. `NotificationsRow` was the
 * first (SVC-67), and it was fixed by mounting the same component on both
 * screens rather than copying it. Copying markup is what let the two surfaces
 * drift apart in the first place, so this one is shared from the start: a
 * change to how signing out works now cannot reach one persona and miss the
 * other.
 *
 * ## Providers have to go offline on the way out
 *
 * `logout()` clears tokens and the push registration, but nothing clears
 * `is_online`. The booking broadcast filters on that flag alone — it never
 * checks whether a usable token exists — so a signed-out provider keeps
 * passing the geo-fence, keeps having offer rows written for them, and hears
 * nothing. The booking looks dispatched and nobody is listening, which is
 * exactly the failure SVC-255 was raised about, arrived at from the other side.
 */
import { useCallback, useState } from "react";
import { Loader2, LogOut } from "lucide-react";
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
import { ListRow } from "@/components/ListRow";
import { useSignOut } from "@/hooks/useSignOut";
import { useT } from "@/i18n/LanguageProvider";

interface LogoutButtonProps {
  /** Consumer profile greys this out mid-edit so unsaved changes aren't lost. */
  disabled?: boolean;
  /**
   * Provider only. When true, the provider is taken offline before signing out
   * and warned first that this stops job requests.
   *
   * `undefined` means "not a provider" and is deliberately distinct from
   * `false` ("a provider who is already offline") — the first skips the status
   * call entirely, the second has nothing to change.
   */
  isOnline?: boolean;
  /**
   * SVC-535, opt-in. `"row"`: a destructive row for a group card (the
   * customer profile). The default outlined button is what the provider
   * screens render. Only the trigger differs; the flow is the same.
   */
  variant?: "button" | "row";
}

export function LogoutButton({
  disabled = false,
  isOnline,
  variant = "button",
}: LogoutButtonProps) {
  // SVC-375: translated on provider/Pro routes only; English on /profile.
  const { t } = useT();
  const { signOut, isBusy } = useSignOut(isOnline);
  const [confirming, setConfirming] = useState(false);

  const handleClick = useCallback(() => {
    // A provider mid-shift is about to stop receiving paid work, and nothing
    // on the way out would otherwise say so. Only asked when it is true —
    // an offline provider, and every consumer, signs out in one tap.
    if (isOnline) {
      setConfirming(true);
      return;
    }
    void signOut();
  }, [isOnline, signOut]);

  return (
    <>
      {variant === "row" ? (
        // No chevron: signing out opens nothing.
        <ListRow
          onClick={handleClick}
          disabled={disabled || isBusy}
          icon={isBusy ? Loader2 : LogOut}
          iconClassName={isBusy ? "animate-spin" : undefined}
          label={t("logout.button")}
          size="fixed"
          tone="destructive"
          chevron={false}
        />
      ) : (
        <button
          onClick={handleClick}
          disabled={disabled || isBusy}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-destructive p-3 text-sm font-medium text-destructive transition-colors hover:bg-destructive/10 disabled:opacity-50"
        >
          {isBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />}
          {t("logout.button")}
        </button>
      )}

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("logout.onlineTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("logout.onlineBody")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("logout.stay")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => void signOut()}>
              {t("logout.signOut")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
