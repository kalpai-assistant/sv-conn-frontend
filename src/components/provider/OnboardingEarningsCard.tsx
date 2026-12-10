/**
 * The earnings card shown right after the onboarding services step (SVC-507).
 *
 * One line per picked service the backend has a trustworthy range for
 * ("AC Repair: ₹30,000–₹45,000 a month"), at most 3, highest first. With none
 * (no services picked, location denied, a city or service with too little
 * data, an error) it shows the same placeholder sentence as the welcome hero.
 * Continue is never disabled: the card must not hold up onboarding.
 */
import { Loader2, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useServices } from "@/hooks/useApi";
import { formatRupees } from "@/i18n/format";
import { useT } from "@/i18n/LanguageProvider";
import { useOnboardingEarnings } from "@/lib/onboarding-earnings";

interface OnboardingEarningsCardProps {
  serviceIds: readonly string[];
  /** `undefined` while the device location is still being resolved. */
  pincode: string | null | undefined;
  onContinue: () => void;
}

export function OnboardingEarningsCard({
  serviceIds,
  pincode,
  onContinue,
}: OnboardingEarningsCardProps) {
  const { t, lang } = useT("provider");
  const earnings = useOnboardingEarnings(serviceIds, pincode ?? null);
  const { data: services } = useServices();
  const nameOf = (id: string) => services?.find((s) => s.id === id)?.name;

  const resolving = pincode === undefined || (pincode !== null && earnings.loading);
  const lines = earnings.lines.filter((line) => nameOf(line.serviceId));

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-center rounded-3xl bg-primary/10 py-8" aria-hidden>
        <TrendingUp className="h-14 w-14 text-primary" strokeWidth={1.5} />
      </div>

      <div className="space-y-2 text-center">
        <h1 className="text-xl font-semibold text-foreground">{t("onboarding.earningsTitle")}</h1>
      </div>

      <div aria-live="polite" className="space-y-3">
        {resolving ? (
          <p className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            {t("onboarding.earningsLoading")}
          </p>
        ) : lines.length > 0 ? (
          <>
            <ul className="space-y-2">
              {lines.map((line) => (
                <li
                  key={line.serviceId}
                  className="tabular-nums rounded-xl border border-border bg-card p-3 text-sm text-foreground"
                >
                  {t("onboarding.earningsLine", {
                    service: nameOf(line.serviceId),
                    low: formatRupees(line.low, lang),
                    high: formatRupees(line.high, lang),
                  })}
                </li>
              ))}
            </ul>
            <p className="text-center text-xs text-muted-foreground">
              {t("onboarding.earningsNote")}
            </p>
          </>
        ) : (
          <p className="tabular-nums text-center text-sm leading-relaxed text-muted-foreground">
            {t("onboarding.welcomeEarnings", {
              low: formatRupees(earnings.low, lang),
              high: formatRupees(earnings.high, lang),
            })}
          </p>
        )}
      </div>

      <Button className="w-full" onClick={onContinue}>
        {t("onboarding.continue")}
      </Button>
    </div>
  );
}
