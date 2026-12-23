/**
 * Hero at the top of Provider Home (SVC-491; compacted in SVC-538).
 *
 * One row: a greeting over the SP's name, and their AccountAvatar on the
 * right. 44 px tall at 360 px, inside the 56 px SVC-538 allows, so the online
 * toggle, the job in hand and the money sit higher on the screen an SP opens
 * 15× a day.
 *
 * - **Greeting + name**: who they are to us. The name is the Heading step
 *   (text-xl semibold), not Display: Home's one big element is not a name.
 * - **Avatar**: keeps its SVC-273 role as the one path to Profile, and
 *   carries the unseen service-request badge (SVC-439).
 *
 * SVC-538 removed the lifetime-earned and jobs-completed stat cards and the
 * streak line from here. Both figures are on the Earnings tab, from the same
 * summary; on Home they made the hero three times taller than the row the
 * ticket asks for.
 */
import { AccountAvatar } from "@/components/AccountAvatar";
import { useT } from "@/i18n/LanguageProvider";
import { useServiceRequestBadge } from "@/hooks/useServiceRequestBadge";

interface ProviderHomeHeroProps {
  name?: string | null;
  photoUrl?: string | null;
}

export function ProviderHomeHero({ name, photoUrl }: ProviderHomeHeroProps) {
  const { t } = useT("provider");
  // SVC-439: unseen service-request resolutions, badged on the avatar.
  const requestBadge = useServiceRequestBadge();

  return (
    <section className="mt-2 flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted-foreground">{t("hero.greeting")}</p>
        <h1 className="truncate text-xl font-semibold text-foreground">
          {name || t("hero.fallbackName")}
        </h1>
      </div>
      <AccountAvatar
        to="/provider/profile"
        name={name}
        photoUrl={photoUrl}
        badgeCount={requestBadge.count}
        badgeLabel={requestBadge.label}
      />
    </section>
  );
}
