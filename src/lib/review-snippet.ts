/**
 * SVC-388 / SVC-548: the shared rules for showing a review snippet.
 *
 * A deleted reviewer (SVC-367) keeps the review but loses the name, and an
 * empty name reads the same. The caller supplies the fallback label: the
 * cards' `ReviewSnippetLine` says "Customer", the service sheet translates it.
 */
import type { ReviewSnippet } from "@/lib/mock-data";

export function reviewerName(snippet: Pick<ReviewSnippet, "reviewerFirstName">): string | null {
  return snippet.reviewerFirstName || null;
}
