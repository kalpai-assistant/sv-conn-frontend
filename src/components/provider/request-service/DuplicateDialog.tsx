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
import { useT } from "@/i18n/LanguageProvider";
import type { API_SimilarityHit } from "@/hooks/useApi";
import { SimilarHits } from "./SimilarHits";

/**
 * The submit's 409 (SVC-438): the server found a catalog service scoring
 * ≥ 0.8. The SP adopts one, or says theirs is different, which resubmits with
 * `confirmed_unique` (that skips only this check; ban, quota and category
 * still apply).
 */
export function DuplicateDialog({
  hits,
  onUseInstead,
  adoptingId,
  isOffered,
  onSubmitAnyway,
  onClose,
  submitting,
  kycBlocked,
}: {
  hits: readonly API_SimilarityHit[] | null;
  onUseInstead: (serviceId: string) => void;
  adoptingId: string | null;
  /** SVC-508: services the SP already offers get "Set your price". */
  isOffered?: (serviceId: string) => boolean;
  onSubmitAnyway: () => void;
  onClose: () => void;
  submitting: boolean;
  /** "Use this instead" got a 403 (KYC not verified). */
  kycBlocked: boolean;
}) {
  const { t } = useT("provider");
  const busy = submitting || adoptingId !== null;
  return (
    <AlertDialog open={hits !== null} onOpenChange={(open) => !open && !busy && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("requestService.duplicate.title")}</AlertDialogTitle>
          <AlertDialogDescription>{t("requestService.duplicate.body")}</AlertDialogDescription>
        </AlertDialogHeader>
        {kycBlocked && (
          <p role="alert" className="rounded-lg bg-muted p-3 text-sm font-medium text-foreground">
            {t("services.kycBlocked")}
          </p>
        )}
        <div className="max-h-[40vh] overflow-y-auto">
          <SimilarHits
            hits={hits ?? []}
            onUseInstead={onUseInstead}
            adoptingId={adoptingId}
            isOffered={isOffered}
            disabled={submitting}
          />
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>
            {t("requestService.duplicate.cancel")}
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={busy}
            onClick={(e) => {
              e.preventDefault();
              onSubmitAnyway();
            }}
          >
            {submitting
              ? t("requestService.submitting")
              : t("requestService.duplicate.submitAnyway")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
