/**
 * Signing out, shared by every control that does it: `LogoutButton` on the
 * profiles and "Leave setup?" in the onboarding wizard (SVC-554). Moved here
 * from `LogoutButton` unchanged; see that file for why a provider has to go
 * offline on the way out.
 */
import { useCallback, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth-context";
import { useSetOnlineStatus } from "@/hooks/useApi";
import { useT } from "@/i18n/LanguageProvider";

/**
 * `isOnline`: only `true` takes the user offline first. A consumer, an offline
 * provider and one whose status hasn't loaded skip that call.
 */
export function useSignOut(isOnline: boolean | undefined) {
  const { t } = useT();
  const navigate = useNavigate();
  const { logout } = useAuth();
  const setOnlineStatus = useSetOnlineStatus();
  const [isBusy, setIsBusy] = useState(false);

  const signOut = useCallback(async () => {
    setIsBusy(true);
    try {
      // Only meaningful for a provider who is actually online. Awaited so the
      // call goes out while the JWT still exists — `logout()` clears it on the
      // next line.
      if (isOnline) {
        try {
          await setOnlineStatus.mutateAsync(false);
        } catch {
          // Signing out must never be blocked by the network. `logout()` is
          // entirely local and works offline today — verified on device — and
          // trapping someone in an account to protect a database flag would be
          // the wrong trade, especially on a handed-back or borrowed phone.
          //
          // But the failure is not swallowed either: silently leaving them
          // online reproduces the very bug this fixes. Say it, and say what
          // undoes it.
          toast.error(t("logout.stillOnline"), { description: t("logout.stillOnlineDetail") });
        }
      }
      logout();
      // Replace: back after signing out must not return to a route that
      // expects a signed-in user.
      navigate({ to: "/", replace: true });
    } finally {
      setIsBusy(false);
    }
  }, [isOnline, setOnlineStatus, logout, navigate, t]);

  return { signOut, isBusy };
}
