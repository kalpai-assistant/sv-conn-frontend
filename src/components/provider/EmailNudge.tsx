import { Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ToneBanner } from "@/components/ToneBanner";
import { useT } from "@/i18n/LanguageProvider";

/**
 * "Add your email to get pricing notices by email" (SVC-486), on the SP's home
 * while their email is empty. Add opens the email sheet; Not now hides it for
 * EMAIL_NUDGE_SNOOZE_DAYS. It never blocks anything: it is only a card.
 *
 * SVC-538: one of Home's nudges, so it wears the one banner layout and its
 * state lives in useEmailNudge. The page mounts the EmailSheet, so the sheet
 * still opens (and closes after a save) wherever this banner is shown.
 */
export function EmailNudge({ onAdd, onNotNow }: { onAdd: () => void; onNotNow: () => void }) {
  const { t } = useT("provider");

  return (
    <ToneBanner
      tone="primary"
      icon={Mail}
      title={t("emailNudge.title")}
      detail={t("emailNudge.body")}
    >
      <span className="mt-3 flex gap-2 pl-8">
        <Button type="button" size="sm" onClick={onAdd}>
          {t("emailNudge.add")}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onNotNow}>
          {t("emailNudge.notNow")}
        </Button>
      </span>
    </ToneBanner>
  );
}
