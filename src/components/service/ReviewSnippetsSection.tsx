/**
 * The service sheet's Reviews section (SVC-392, real data since SVC-548).
 *
 * One real review, or nothing at all:
 *
 * - The snippet is the service's `latest_review_snippet` from the cached
 *   `GET /services` list; the "★ 4.8 · 1.2k reviews" summary is the cached
 *   detail's rating (`useServiceReviews`). No new request.
 * - No snippet → no heading, no empty state. The sheet's Reviews chip reads
 *   the same hook, so it goes with the section.
 * - The backend's 10-review gate is the only threshold.
 * - The summary is omitted while the detail loads and when it has no rating.
 *   It sits in the heading row, so it appears without moving the card.
 * - The card has no star row: a snippet carries no per-review rating.
 */
import { Star } from "lucide-react";
import { Section } from "@/components/Section";
import { useServiceReviews } from "@/hooks/useServiceReviews";
import { useT } from "@/i18n/LanguageProvider";
import { formatDaysAgo } from "@/lib/date";
import { formatCompactCount } from "@/lib/format-count";
import { reviewerName } from "@/lib/review-snippet";

export function ReviewSnippetsSection({ serviceId }: { serviceId: string }) {
  const { t } = useT();
  const { snippet, rating } = useServiceReviews(serviceId);
  if (!snippet) return null;

  return (
    <div className="px-4 pt-5">
      <Section
        title={t("serviceSheet.sections.reviews")}
        action={
          rating ? (
            <p className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
              <Star aria-hidden="true" className="size-3.5 fill-current text-primary" />
              <span>
                {t("serviceSheet.reviews.summary", {
                  average: rating.average.toFixed(1),
                  count: formatCompactCount(rating.count),
                })}
              </span>
            </p>
          ) : null
        }
      >
        <article className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">
            <span className="font-medium text-foreground">
              {reviewerName(snippet) ?? t("serviceSheet.reviews.anonymous")}
            </span>
            <span aria-hidden="true"> · </span>
            <span>{formatDaysAgo(snippet.createdAt)}</span>
          </p>
          <p className="mt-2 text-sm leading-relaxed text-foreground">{snippet.text}</p>
        </article>
      </Section>
    </div>
  );
}
