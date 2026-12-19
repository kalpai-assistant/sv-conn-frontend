/**
 * The Language row on Profile (SVC-375): what is in force, and the picker.
 *
 * On `/provider/profile` for an SP, and on `/profile` for a team Pro — the
 * screen their avatar opens. `/profile` is a customer route and stays
 * English, so there the row reads "Language" with the chosen language's own
 * name beside it.
 *
 * Renders nothing while `i18n_enabled` is off, so with the switch off the
 * screen is exactly what it was.
 */
import { useState } from "react";
import { Languages } from "lucide-react";
import { ListRow } from "@/components/ListRow";
import { useT } from "@/i18n/LanguageProvider";
import { useStoredLanguage } from "@/i18n/language";
import { LANGUAGE_NAMES } from "@/i18n/languages";
import { useAuth } from "@/lib/auth-context";
import { LanguageSheet } from "./LanguageSheet";

/** `size="fixed"` (SVC-535, opt-in): the customer profile's 56 px row. */
export function LanguageRow({ size = "default" }: { size?: "default" | "fixed" } = {}) {
  const { user } = useAuth();
  const { t } = useT();
  const stored = useStoredLanguage();
  const [open, setOpen] = useState(false);
  if (user?.i18n_enabled !== true) return null;

  const chosen = stored ?? user.preferred_language ?? "en";
  return (
    <>
      {/* SVC-549: a ListRow, so it sits in the profile screens' row groups. */}
      <ListRow
        onClick={() => setOpen(true)}
        size={size}
        icon={Languages}
        label={t("language.row")}
        trailing={
          <span lang={chosen} className="text-sm text-muted-foreground">
            {LANGUAGE_NAMES[chosen].native}
          </span>
        }
      />
      {open && <LanguageSheet open={open} onOpenChange={setOpen} />}
    </>
  );
}
