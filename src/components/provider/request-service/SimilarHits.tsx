import { Loader2 } from "lucide-react";
import { useT } from "@/i18n/LanguageProvider";
import type { API_SimilarityHit } from "@/hooks/useApi";

/**
 * Suggested matches for a proposed service (SVC-438). A catalog hit can be
 * adopted ("Use this instead"). Another SP's pending request has no service
 * yet, so it only says someone already asked.
 */
export function SimilarHits({
  hits,
  onUseInstead,
  adoptingId,
  disabled = false,
}: {
  hits: readonly API_SimilarityHit[];
  onUseInstead: (serviceId: string) => void;
  adoptingId: string | null;
  disabled?: boolean;
}) {
  const { t } = useT("provider");
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
      {hits.map((hit) => (
        <li
          key={hit.service_id ?? hit.request_id ?? hit.service_name}
          className="flex items-center gap-3 p-3"
        >
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-foreground">{hit.service_name}</p>
            {hit.source === "catalog" ? (
              <p className="truncate text-xs text-muted-foreground">{hit.category_name}</p>
            ) : (
              // A sentence, not a label: wraps rather than cutting off "(under review)".
              <p className="text-xs text-muted-foreground">
                {t("requestService.suggestions.pendingElsewhere")}
              </p>
            )}
          </div>
          {hit.source === "catalog" && hit.service_id && (
            <button
              type="button"
              disabled={disabled || adoptingId !== null}
              onClick={() => onUseInstead(hit.service_id!)}
              className="flex shrink-0 items-center gap-1.5 rounded-lg bg-primary/10 px-3 py-2 text-xs font-semibold text-primary disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-primary"
            >
              {adoptingId === hit.service_id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {t("requestService.suggestions.useInstead")}
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
