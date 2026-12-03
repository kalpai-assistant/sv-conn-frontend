/**
 * Locality index at /pune (SVC-498).
 *
 * Grid of cards, one per locality, linking to /pune/<slug>. Deliberately
 * terse — localities are search-reached (SEO landing pages), so the
 * index exists mostly for internal linking and sitemap discovery rather
 * than as a user-facing nav entry.
 */
import { ArrowRight } from "lucide-react";

import { BlogLayout } from "../blog/BlogLayout";
import { trackEvent } from "../analytics";
import { LOCALITIES } from "./registry";

export function LocalityIndex() {
  return (
    <BlogLayout>
      <section className="mx-auto max-w-3xl px-6 py-14 md:py-20">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">
          Pune neighbourhoods
        </p>
        <h1 className="mt-4 text-4xl font-extrabold tracking-[-0.02em] text-foreground md:text-5xl">
          Home services across Pune, by locality.
        </h1>
        <p className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground">
          Deep cleaning, AC service, plumbing, electrical, appliance repair and in-home salon —
          delivered by verified EazyServ pros to your door. Pick your neighbourhood below.
        </p>

        <ul className="mt-12 grid gap-4 sm:grid-cols-2">
          {LOCALITIES.map((locality) => (
            <li key={locality.slug}>
              <a
                href={`/pune/${locality.slug}`}
                onClick={() => trackEvent("locality_card_click", { slug: locality.slug })}
                className="group block rounded-2xl border border-border bg-card p-6 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-[0_18px_40px_-12px_color-mix(in_oklab,var(--primary)_18%,transparent)]"
              >
                <h2 className="text-xl font-semibold text-foreground transition-colors group-hover:text-primary">
                  {locality.name}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {locality.trustSignals[0]}
                </p>
                <p className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary">
                  See services <ArrowRight className="h-4 w-4" aria-hidden />
                </p>
              </a>
            </li>
          ))}
        </ul>
      </section>
    </BlogLayout>
  );
}
