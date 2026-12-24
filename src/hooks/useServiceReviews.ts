/**
 * SVC-548: a service's review data for the sheet, from what's already cached.
 *
 * - `snippet` comes from the `GET /services` list (`useServices`): only that
 *   route carries `latest_review_snippet`; the detail returns none by design.
 * - `rating` comes from `GET /services/{id}` (`useServiceDetail`, the query
 *   the sheet already makes): only the detail carries the average and count.
 *
 * Both are null below the backend's 10-review gate. The app keeps no
 * threshold of its own: a snippet is shown whenever the backend sends one.
 * The sheet's `hasReviews` and the Reviews section both read this, so the
 * section and its chip can't disagree.
 */
import { useServiceDetail, useServices } from "@/hooks/useApi";
import type { ReviewSnippet } from "@/lib/mock-data";

export interface ServiceReviews {
  snippet: ReviewSnippet | null;
  /** Null while the detail loads, and when it has no rating. */
  rating: { average: number; count: number } | null;
}

export function useServiceReviews(serviceId: string): ServiceReviews {
  const { data: services } = useServices();
  const { data: detail } = useServiceDetail(serviceId);
  const snippet = services?.find((s) => s.id === serviceId)?.reviewSnippet ?? null;
  const rating =
    detail && detail.ratingAverage != null && detail.ratingCount
      ? { average: detail.ratingAverage, count: detail.ratingCount }
      : null;
  return { snippet, rating };
}
