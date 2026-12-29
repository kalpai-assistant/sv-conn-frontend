/**
 * The online/offline control on SP Home and Pro Home (SVC-508 item 10).
 * It replaces SVC-491's pulsing CTA and the Pro's Switch card, by Tushar's
 * decision.
 *
 * Why it looks like this (the SVC-491 button confused SPs):
 * - The button names the action ("Go online"), never the state. A button
 *   reading "Offline" reads as "tap to go offline".
 * - The state is the card itself: muted while offline, green-tinted while
 *   online. Only the small online dot pulses, and only while online. Nothing
 *   pulses to invite a tap.
 * - Going offline stops paid work arriving, so it asks first. Going online
 *   doesn't.
 * - The state shown is the server's. While a write is in flight the button
 *   says "Going online…" and is disabled; a failure leaves the card as it was.
 *
 * Shared copy is in common.json (`workStatus`). The caller's `hint` replaces
 * the detail line when it has something more specific to say, such as KYC.
 */
import { useState } from "react";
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
import { Button } from "@/components/ui/button";
import type { WorkStatus } from "@/hooks/useWorkStatus";
import { useT } from "@/i18n/LanguageProvider";
import { hapticImpactMedium } from "@/lib/haptics";
import { cn } from "@/lib/utils";

export function WorkStatusDot({ online, className }: { online: boolean; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block h-2.5 w-2.5 shrink-0 rounded-full",
        online
          ? "bg-success animate-pulse motion-reduce:animate-none"
          : "border-2 border-muted-foreground",
        className,
      )}
    />
  );
}

export function WorkStatusCard({
  status,
  hint,
  className,
}: {
  status: WorkStatus;
  hint?: string;
  className?: string;
}) {
  const { t } = useT();
  const [confirming, setConfirming] = useState(false);
  const { isOnline, pending, canGoOnline, canGoOffline, setOnline } = status;
  const busy = pending !== null;

  const goOnline = () => {
    if (busy || !canGoOnline) return;
    hapticImpactMedium();
    void setOnline(true);
  };

  const confirmOffline = () => {
    setConfirming(false);
    hapticImpactMedium();
    void setOnline(false);
  };

  return (
    <section
      aria-label={t("workStatus.sectionLabel")}
      className={cn(
        "mt-6 rounded-xl border p-4",
        isOnline ? "border-success/30 bg-success/10" : "border-border bg-muted/40",
        className,
      )}
    >
      {/* With large text the button drops below the status. No min-w-0 on the
          status: its longest word must count, or it runs into the button. */}
      <div className="flex flex-wrap items-start gap-3">
        <div role="status" aria-live="polite" className="flex grow basis-28 items-start gap-3">
          <WorkStatusDot online={isOnline} className="mt-1.5" />
          <div className="min-w-0">
            {/* SVC-508 F3: foreground, not text-success. The green on its own
                tint measured 2.39:1 in light theme; the dot, tint and border
                carry the online signal. */}
            <p className="font-semibold text-foreground">
              {isOnline ? t("workStatus.online") : t("workStatus.offline")}
            </p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {hint ?? (isOnline ? t("workStatus.onlineDetail") : t("workStatus.offlineDetail"))}
            </p>
          </div>
        </div>
        {isOnline && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="ml-auto shrink-0 focus-visible:ring-2 focus-visible:ring-primary"
            disabled={busy || !canGoOffline}
            onClick={() => setConfirming(true)}
          >
            {pending === false ? t("workStatus.goingOffline") : t("workStatus.goOffline")}
          </Button>
        )}
      </div>

      {!isOnline && (
        <Button
          type="button"
          size="lg"
          className="mt-4 h-12 w-full rounded-xl text-base font-semibold focus-visible:ring-2 focus-visible:ring-primary"
          disabled={busy || !canGoOnline}
          onClick={goOnline}
        >
          {pending === true ? t("workStatus.goingOnline") : t("workStatus.goOnline")}
        </Button>
      )}

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("workStatus.confirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("workStatus.confirmBody")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("workStatus.stayOnline")}</AlertDialogCancel>
            <AlertDialogAction onClick={confirmOffline}>
              {t("workStatus.goOffline")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
