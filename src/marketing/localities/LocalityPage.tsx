/**
 * Shared /pune/<slug> locality view (SVC-498).
 *
 * Mirrors `../blog/BlogPost.tsx` — wraps the locality's React content
 * component in the blog shell + a prose container so /pune/<slug> and
 * /blog/<slug> feel like one brand surface. The `.prose-marketing`
 * styles live inside BlogPost; locality content doesn't need its own
 * duplicate copy because the page bodies are structured sections, not
 * long-form prose.
 *
 * Content slots the locality component between a hero (name + Pune
 * badge) and a trailer that always surfaces:
 *   - "Services available here" linking to /services/<slug>
 *     (SVC-502, sibling PR publishes those pages in parallel)
 *   - "Get the app" deep-link to /download?service=<first-slug>
 *     (SVC-502 sibling wires the ?service= param on the app side; we
 *     emit the URL now and the receiver is wired in parallel)
 *   - A locality-specific FAQ the content file owns
 */
import { Suspense, type ComponentType } from "react";
import { ArrowRight } from "lucide-react";

import { BlogLayout } from "../blog/BlogLayout";
import { trackEvent } from "../analytics";
import type { LocalityMeta, ServiceSlug } from "./registry";

// Human-readable labels for the services we cross-link to. Kept
// alongside the page shell rather than in locality-meta.ts because
// the labels are a presentation concern — a service rename is a
// sibling PR's edit, this map is the one we touch.
const SERVICE_LABELS: Record<ServiceSlug, string> = {
  "home-deep-cleaning": "Home deep cleaning",
  "ac-service": "AC service and repair",
  "appliance-repair": "Appliance repair",
  plumbing: "Plumbing",
  electrical: "Electrical",
  salon: "Salon at home",
};

export function LocalityPage({
  meta,
  Component,
}: {
  meta: LocalityMeta;
  Component: ComponentType;
}) {
  const firstService = meta.servicesSlugs[0];
  const downloadHref = firstService ? `/download?service=${firstService}` : "/download";

  return (
    <BlogLayout>
      <article className="mx-auto max-w-3xl px-6 py-14 md:py-20">
        <header className="mb-10 border-b border-border/60 pb-10">
          <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
            <span className="rounded-full bg-primary/10 px-2.5 py-0.5">{meta.city}</span>
            <span className="text-muted-foreground">·</span>
            <span className="text-muted-foreground">Neighbourhood</span>
          </p>
          <h1 className="mt-4 text-4xl font-extrabold tracking-[-0.025em] text-foreground md:text-5xl">
            Home services in {meta.name}, {meta.city}
          </h1>
          <p className="mt-5 text-base leading-relaxed text-muted-foreground md:text-lg">
            {meta.description}
          </p>
        </header>

        <div className="prose-marketing">
          <Suspense fallback={<LocalityLoadingSkeleton />}>
            <Component />
          </Suspense>
        </div>

        <section className="mt-14 rounded-2xl border border-border bg-card p-7 shadow-sm">
          <h2 className="text-lg font-semibold text-foreground md:text-xl">
            Services available in {meta.name}
          </h2>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            {meta.servicesSlugs.map((slug) => (
              <li key={slug}>
                <a
                  href={`/services/${slug}`}
                  onClick={() =>
                    trackEvent("locality_service_click", {
                      locality: meta.slug,
                      service: slug,
                    })
                  }
                  className="focus-inset group flex items-center justify-between rounded-xl border border-border bg-background px-4 py-3 text-sm font-semibold text-foreground transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:text-primary hover:shadow-md"
                >
                  <span>{SERVICE_LABELS[slug]}</span>
                  <ArrowRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                </a>
              </li>
            ))}
          </ul>
        </section>

        <aside className="mt-10 rounded-2xl border border-primary/20 bg-primary/5 p-7 text-center">
          <h2 className="text-lg font-semibold text-foreground md:text-xl">
            Book in {meta.name} from the app
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
            Pick a service, confirm the slot, share the OTP at the door. No haggling, no surprise
            invoices.
          </p>
          <a
            href={downloadHref}
            onClick={() =>
              trackEvent("locality_download_click", {
                locality: meta.slug,
                service: firstService ?? "none",
              })
            }
            className="focus-inset group mt-5 inline-flex items-center justify-center rounded-xl bg-primary px-6 py-3 text-base font-semibold text-primary-foreground shadow-md shadow-primary/20 transition-all hover:shadow-lg hover:shadow-primary/30 hover:brightness-110"
          >
            Download for Android
            <ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </a>
        </aside>
      </article>
    </BlogLayout>
  );
}

function LocalityLoadingSkeleton() {
  return (
    <div className="min-h-[40vh] text-sm text-muted-foreground" aria-live="polite">
      Loading locality page…
    </div>
  );
}

/**
 * Shared FAQ block each locality content component renders. Kept here
 * (not in each per-locality TSX) so the markup stays consistent; the
 * content file passes locality-specific Q/A in and this owns layout
 * and the .prose-marketing-escape wrapper that prevents the prose
 * rules above from styling the FAQ as plain paragraphs.
 */
export function LocalityFaq({ items }: { items: readonly { q: string; a: string }[] }) {
  return (
    <section className="mt-10">
      <h2>Frequently asked</h2>
      <dl className="mt-4 divide-y divide-border/60 rounded-2xl border border-border/60 bg-card">
        {items.map((item) => (
          <div key={item.q} className="px-5 py-5">
            <dt className="text-sm font-semibold text-foreground md:text-base">{item.q}</dt>
            <dd className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.a}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
