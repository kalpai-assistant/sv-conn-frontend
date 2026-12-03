/**
 * "● Online" / "○ Offline" beside the avatar on the SP's Bookings and
 * Earnings tabs (SVC-508 item 10). Tapping it goes to Home, where the status
 * card changes it. Not on Home itself: the card is right there.
 *
 * Reads the same hook as the card, so the two can't disagree. Nothing renders
 * until the server has answered: a guessed "Offline" would be a lie for an
 * SP who is online.
 */
import { Link } from "@tanstack/react-router";
import { WorkStatusDot } from "@/components/WorkStatusCard";
import { useSpWorkStatus } from "@/hooks/useWorkStatus";
import { useT } from "@/i18n/LanguageProvider";
import { cn } from "@/lib/utils";

export function WorkStatusPill() {
  const { t } = useT();
  const { isOnline, loaded } = useSpWorkStatus();
  if (!loaded) return null;
  return (
    <Link
      to="/provider"
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
        // SVC-508 F3: green text on its tint was 2.39:1 in light theme; the
        // dot and tint carry the state, the text stays readable.
        isOnline ? "bg-success/10 text-foreground" : "bg-secondary text-muted-foreground",
      )}
    >
      <WorkStatusDot online={isOnline} className="h-2 w-2" />
      {isOnline ? t("workStatus.pillOnline") : t("workStatus.pillOffline")}
    </Link>
  );
}
