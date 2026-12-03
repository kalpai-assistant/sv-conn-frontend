/**
 * The SP's or Pro's online/offline (accepting jobs) state behind the status
 * card and the tab pill (SVC-508 item 10). Not `useOnlineStatus`, which is
 * the device's network state (SVC-351).
 *
 * One hook per app, one shape, so the card on Home, the pill on the other
 * tabs and Home's checklist row can't disagree:
 *
 * - `isOnline` is server truth only, never optimistic. The card turns green
 *   when the server says so, and a failed write leaves it where it was, so
 *   there is nothing to revert.
 * - `pending` is the target of any status write in flight, read from the
 *   mutation cache by key. So it covers a write started elsewhere too, such
 *   as LogoutButton's go-offline.
 * - Coming back to the front refetches the status. It never writes it: going
 *   online means "I am accepting jobs", not "the app is open" (SVC-155 AC 3).
 */
import { useCallback, useEffect } from "react";
import { useMutationState, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { SP_ONLINE_MUTATION_KEY, useProviderProfile, useSetOnlineStatus } from "@/hooks/useApi";
import {
  PRO_ME_QUERY_KEY,
  PRO_ONLINE_MUTATION_KEY,
  useSetProOnline,
  type ProMe,
} from "@/hooks/usePro";
import { recheckProLocation } from "@/hooks/useProHeartbeat";
import { useT } from "@/i18n/LanguageProvider";
import { ApiError } from "@/lib/api";
import { onlineMoves, onlineToggleErrorText } from "@/lib/online-status";
import { askForProLocation } from "@/lib/pro-location";

export interface WorkStatus {
  /** Server truth. False until the first answer arrives. */
  isOnline: boolean;
  /** True once the server has answered at least once. */
  loaded: boolean;
  /** Where a status write in flight is headed, or null when none is. */
  pending: boolean | null;
  canGoOnline: boolean;
  canGoOffline: boolean;
  /**
   * Ask the server for `next`. Resolves true when it agreed. A failure is
   * reported here (a toast) and resolves false; it never throws.
   */
  setOnline: (next: boolean) => Promise<boolean>;
}

function usePendingTarget(mutationKey: QueryKey): boolean | null {
  const targets = useMutationState({
    filters: { mutationKey, status: "pending" },
    select: (mutation) => mutation.state.variables as boolean,
  });
  return targets.length > 0 ? targets[targets.length - 1] : null;
}

/**
 * Refetch `queryKey` when the native app returns to the foreground. The web
 * build needs nothing here: React Query already refetches on focus.
 *
 * Read-only on purpose (SVC-155 AC 3): this must never write the status.
 */
function useRefetchOnResume(queryKey: QueryKey) {
  const queryClient = useQueryClient();
  // A string, so a fresh array literal each render doesn't re-subscribe.
  const keyJson = JSON.stringify(queryKey);
  useEffect(() => {
    let cancelled = false;
    let remove: (() => void) | undefined;
    void (async () => {
      try {
        const { Capacitor } = await import("@capacitor/core");
        if (!Capacitor.isNativePlatform()) return;
        const { App } = await import("@capacitor/app");
        const handle = await App.addListener("appStateChange", ({ isActive }) => {
          if (isActive) void queryClient.invalidateQueries({ queryKey: JSON.parse(keyJson) });
        });
        if (cancelled) void handle.remove();
        else remove = () => void handle.remove();
      } catch {
        // No native bridge: the web path, covered by focus refetch.
      }
    })();
    return () => {
      cancelled = true;
      remove?.();
    };
  }, [queryClient, keyJson]);
}

/** The SP's own status: GET /providers/me, PATCH /providers/me/status. */
export function useSpWorkStatus(): WorkStatus {
  const { t, lang } = useT("provider");
  const navigate = useNavigate();
  const { data: profile } = useProviderProfile();
  const { mutateAsync } = useSetOnlineStatus();
  const pending = usePendingTarget(SP_ONLINE_MUTATION_KEY);
  useRefetchOnResume(["providerProfile"]);

  const { canGoOnline, canGoOffline } = onlineMoves(profile?.kyc_status === "verified");

  const setOnline = useCallback(
    async (next: boolean) => {
      if (next ? !canGoOnline : !canGoOffline) return false;
      try {
        await mutateAsync(next);
        return true;
      } catch (err) {
        // SVC-257: no service area means dispatch can't see them. Send them
        // to the wizard step that sets it instead of a dead-end toast.
        if (err instanceof ApiError && err.code === "SERVICE_AREA_MISSING") {
          toast.error(t("home.serviceAreaMissing"));
          void navigate({ to: "/provider/onboarding" });
        } else {
          toast.error(onlineToggleErrorText(err, t("home.toggleFailed"), lang));
        }
        return false;
      }
    },
    [canGoOnline, canGoOffline, mutateAsync, navigate, t, lang],
  );

  return {
    isOnline: profile?.is_online ?? false,
    loaded: profile !== undefined,
    pending,
    canGoOnline,
    canGoOffline,
    setOnline,
  };
}

/** A Pro's own status: `me` from /pros/me, POST /pros/me/online. */
export function useProWorkStatus(me: ProMe | null | undefined): WorkStatus {
  const { t, lang } = useT("pro");
  const { mutateAsync } = useSetProOnline();
  const pending = usePendingTarget(PRO_ONLINE_MUTATION_KEY);
  useRefetchOnResume(PRO_ME_QUERY_KEY);

  const { canGoOnline, canGoOffline } = onlineMoves(me?.kyc_status === "verified");

  const setOnline = useCallback(
    async (next: boolean) => {
      if (next ? !canGoOnline : !canGoOffline) return false;
      try {
        await mutateAsync(next);
      } catch (err) {
        toast.error(onlineToggleErrorText(err, t("home.toggleFailed"), lang));
        return false;
      }
      // Ask for location after going online, never before: a Pro who says no
      // is still online (warn, never block — Tushar, 2026-10-08), and the
      // banner keeps asking. The tap that got here is the user gesture the
      // permission dialog needs. Its own failure is not a failed toggle.
      if (next) {
        await askForProLocation().catch(() => null);
        await recheckProLocation().catch(() => null);
      }
      return true;
    },
    [canGoOnline, canGoOffline, mutateAsync, t, lang],
  );

  return {
    isOnline: me?.is_online ?? false,
    loaded: me != null,
    pending,
    canGoOnline,
    canGoOffline,
    setOnline,
  };
}
