/**
 * "What's covered" — side-by-side included / excluded lists (SVC-392).
 *
 * Supersedes the standalone amber `ExclusionsSection` that SVC-340 shipped
 * (the amber card lived at the bottom of the sheet, alone). The new design
 * from SVC-392 pairs inclusions and exclusions so the user sees the scope
 * boundary in one glance — the sheet now surfaces trust-and-scope near the
 * top rather than hiding exclusions behind other sections.
 *
 * ## Rendering rules
 *
 * - If BOTH lists are empty, render nothing — this surface is for services
 *   that have scope copy, not every service.
 * - SVC-533 (SS4): the two lists stack in one column. Side by side they were
 *   ~150 px each at 339 px and wrapped a word per line.
 * - Colour sits on the icons only: ✓ `text-success`, ✕ `text-destructive`.
 *   Item text is `text-foreground`; no literal greens or reds.
 * - SVC-533 (F2): the two sub-headings are `text-sm font-medium` muted, so
 *   they sit under the h4 "What's covered" (text-sm semibold), not over it.
 */
import { Check, X } from "lucide-react";

export function IncludedExcludedSection({
  included,
  excluded,
}: {
  included: string[];
  excluded: string[];
}) {
  if (included.length === 0 && excluded.length === 0) return null;

  return (
    <section aria-labelledby="covered-heading" className="px-4 pt-5">
      <h4 id="covered-heading" className="mb-3 text-sm font-semibold text-foreground">
        What&apos;s covered
      </h4>
      <div className="grid grid-cols-1 gap-3">
        {included.length > 0 && <IncludedList items={included} />}
        {excluded.length > 0 && <ExcludedList items={excluded} />}
      </div>
    </section>
  );
}

function IncludedList({ items }: { items: string[] }) {
  return (
    <div className="rounded-xl border border-success/20 bg-success/5 p-4">
      <h5 className="mb-3 text-sm font-medium text-muted-foreground">What&apos;s included</h5>
      <ul className="flex flex-col gap-2.5">
        {items.map((item, i) => (
          <li key={i} className="flex items-start gap-2 text-sm leading-snug text-foreground">
            <Check
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-success"
              strokeWidth={3}
            />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ExcludedList({ items }: { items: string[] }) {
  return (
    <div className="rounded-xl border border-border bg-muted p-4">
      <h5 className="mb-3 text-sm font-medium text-muted-foreground">Not included</h5>
      <ul className="flex flex-col gap-2.5">
        {items.map((item, i) => (
          <li key={i} className="flex items-start gap-2 text-sm leading-snug text-foreground">
            <X
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-destructive"
              strokeWidth={2.5}
            />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
