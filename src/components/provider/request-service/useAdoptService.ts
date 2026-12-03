import { useCallback, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { ApiError } from "@/lib/api";
import { errorText } from "@/i18n/errors";
import { useT } from "@/i18n/LanguageProvider";
import { useProviderServices, useToggleProviderService } from "@/hooks/useApi";

/**
 * "Use this instead" on a suggested catalog service (SVC-438): leave the
 * request flow, add the service through the normal subscribe, and land on its
 * Prices panel, because the SP sets their own price (SVC-412). Nothing is
 * priced for them. Skips the subscribe when they already offer it.
 *
 * Subscribing still needs verified KYC: a 403 sets `kycBlocked`, and the caller
 * shows the same hint as the services list, without navigating. The hint is
 * cleared when a new attempt starts; the caller clears it on a step change.
 */
export function useAdoptService() {
  const { t, lang } = useT("provider");
  const navigate = useNavigate();
  const { data: subscribed } = useProviderServices();
  const toggle = useToggleProviderService();
  const [adoptingId, setAdoptingId] = useState<string | null>(null);
  const [kycBlocked, setKycBlocked] = useState(false);

  // A push, not a replace: Back from Prices returns to the step the SP was on,
  // and the flow's kept draft restores their answers there.
  const openPrices = (serviceId: string) =>
    void navigate({ to: "/provider/profile", search: { pricing: serviceId } });

  // The hint belongs to one attempt: a new attempt or a step change clears it.
  const clearKycBlocked = useCallback(() => setKycBlocked(false), []);

  const adopt = (serviceId: string) => {
    setKycBlocked(false);
    if (subscribed?.includes(serviceId)) {
      openPrices(serviceId);
      return;
    }
    setAdoptingId(serviceId);
    toggle.mutate(
      { serviceId, subscribe: true },
      {
        onSuccess: () => openPrices(serviceId),
        onError: (err) => {
          if (err instanceof ApiError && err.status === 403) setKycBlocked(true);
          else toast.error(errorText(err, t("services.toggleFailed"), lang));
        },
        onSettled: () => setAdoptingId(null),
      },
    );
  };

  // SVC-508: the suggestions say "You already offer this" + "Set your price"
  // for these. False while the list is loading: the adopt itself still checks.
  const isOffered = useCallback(
    (serviceId: string) => !!subscribed?.includes(serviceId),
    [subscribed],
  );

  return { adopt, adoptingId, kycBlocked, clearKycBlocked, isOffered };
}
