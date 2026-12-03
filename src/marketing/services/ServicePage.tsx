/**
 * Shared service-detail page layout (SVC-502).
 *
 * Renders at /services/<slug>. Reads meta from the registry, lazy-mounts
 * the per-service body component, and wraps both in a consistent shell:
 * hero, included/excluded, duration + prep, "who shows up", service FAQ,
 * locality cross-links, and a CTA to /download?service=<slug>.
 *
 * DELIBERATE OMISSIONS (per Vipul)
 *   - Hero price badge: on hold. SVC-406 will add a priceFromINR /
 *     priceToINR to ServiceMeta later. Placeholder comment below so the
 *     insertion point is obvious.
 *   - Hero photo: blocked on SVC-401. Shipping with a gradient-and-type
 *     hero is OK'd; `heroPhoto?: string` is a one-line add once art lands.
 */
import { Suspense, type ComponentType } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  Clock,
  MapPin,
  ShieldCheck,
  XCircle,
} from "lucide-react";

import { trackEvent } from "../analytics";
import type { ServiceMeta } from "./service-meta";

type Locality = { slug: string; name: string };

// Mirrors Agent A's SVC-498 locality slugs. Kept here (not imported from
// localities) so a transient compile error in that sibling PR doesn't
// cascade into this page. Presentation name map; if a slug isn't here,
// we render the slug-cased label as a safe fallback.
const LOCALITY_NAMES: Readonly<Record<string, string>> = {
  baner: "Baner",
  kothrud: "Kothrud",
  "viman-nagar": "Viman Nagar",
  hinjewadi: "Hinjewadi",
  wakad: "Wakad",
  aundh: "Aundh",
  "koregaon-park": "Koregaon Park",
  kharadi: "Kharadi",
};

function prettifyLocalitySlug(slug: string): string {
  return (
    LOCALITY_NAMES[slug] ??
    slug
      .split("-")
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ")
  );
}

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rem = minutes % 60;
  if (rem === 0) return `${hours} hr`;
  return `${hours} hr ${rem} min`;
}

export function ServicePage({ meta, Component }: { meta: ServiceMeta; Component: ComponentType }) {
  const localities: Locality[] = (meta.localitiesSlugs ?? []).map((slug) => ({
    slug,
    name: prettifyLocalitySlug(slug),
  }));

  return (
    <ServiceLayout>
      <article className="mx-auto max-w-3xl px-6 py-14 md:py-20">
        {/* ---------------------------------------------------------------
            Hero. Price badge intentionally absent — SVC-406 will add it to
            ServiceMeta and render it here. Hero photo absent — SVC-401.
            --------------------------------------------------------------- */}
        <header className="border-b border-border/60 pb-10">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">EazyServ</p>
          <h1 className="mt-4 text-4xl font-extrabold tracking-[-0.025em] text-foreground md:text-5xl">
            {meta.name}
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground md:text-lg">
            {meta.shortBlurb}
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/5 px-3 py-1 text-xs font-semibold text-primary">
              <MapPin className="h-3.5 w-3.5" aria-hidden />
              Available in Pune
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
              <Clock className="h-3.5 w-3.5" aria-hidden />
              Typically {formatDuration(meta.typicalDurationMinutes)}
            </span>
          </div>
        </header>

        {/* ---------------------------------------------------------------
            Included / excluded. Two-column on desktop, stacked on mobile.
            Always surfaces the parts-separate caveat below (refund.md §5).
            --------------------------------------------------------------- */}
        <section className="mt-12">
          <h2 className="text-2xl font-bold tracking-[-0.02em] text-foreground md:text-3xl">
            What's included
          </h2>
          <div className="mt-6 grid gap-6 md:grid-cols-2">
            <ul className="space-y-3">
              {meta.included.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2 text-sm leading-relaxed text-muted-foreground"
                >
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                    aria-hidden
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <ul className="space-y-3">
              {meta.excluded.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2 text-sm leading-relaxed text-muted-foreground"
                >
                  <XCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"
                    aria-hidden
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
          <p className="mt-6 rounded-lg border border-border/60 bg-muted/30 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
            Parts, consumables and materials beyond the included kit are
            billed separately and shown on your final bill before you pay.
            The service rate itself is locked when you book.
          </p>
        </section>

        {/* ---------------------------------------------------------------
            Typical duration + prep checklist.
            --------------------------------------------------------------- */}
        {meta.prepNotes && meta.prepNotes.length > 0 && (
          <section className="mt-12">
            <h2 className="text-2xl font-bold tracking-[-0.02em] text-foreground md:text-3xl">
              Before the pro arrives
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              Typical on-site time is {formatDuration(meta.typicalDurationMinutes)}. A quick
              checklist to keep that honest:
            </p>
            <ul className="mt-6 space-y-3">
              {meta.prepNotes.map((note) => (
                <li
                  key={note}
                  className="flex items-start gap-2 text-sm leading-relaxed text-muted-foreground"
                >
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
                  <span>{note}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* ---------------------------------------------------------------
            "Who shows up" — honest-but-fuzzy. No fabricated training hours
            or certification counts. Per Vipul.
            --------------------------------------------------------------- */}
        <section className="mt-12 rounded-2xl border border-border bg-card p-6 md:p-8">
          <h2 className="text-2xl font-bold tracking-[-0.02em] text-foreground md:text-3xl">
            Who shows up
          </h2>
          <ul className="mt-5 space-y-4">
            <li className="flex items-start gap-3 text-sm leading-relaxed text-muted-foreground">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
              <span>
                <strong className="text-foreground">KYC-verified.</strong> ID, address and
                background checks clear before the pro can accept a single job.
              </span>
            </li>
            <li className="flex items-start gap-3 text-sm leading-relaxed text-muted-foreground">
              <BadgeCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
              <span>
                <strong className="text-foreground">In uniform with ID.</strong> You see their name,
                photo and rating in the app before they arrive.
              </span>
            </li>
            <li className="flex items-start gap-3 text-sm leading-relaxed text-muted-foreground">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
              <span>
                <strong className="text-foreground">Own tools.</strong> The pro brings the standard
                toolkit for the job. Anything beyond standard is flagged in your estimate.
              </span>
            </li>
          </ul>
        </section>

        {/* ---------------------------------------------------------------
            Long-form service body (per-slug <slug>.tsx). Lazy-mounted.
            --------------------------------------------------------------- */}
        <section className="mt-12">
          <div className="service-prose">
            <Suspense fallback={<ServiceBodySkeleton />}>
              <Component />
            </Suspense>
          </div>
        </section>

        {/* ---------------------------------------------------------------
            Service-specific FAQ.
            --------------------------------------------------------------- */}
        {meta.faq.length > 0 && (
          <section className="mt-12">
            <h2 className="text-2xl font-bold tracking-[-0.02em] text-foreground md:text-3xl">
              Frequently asked
            </h2>
            <dl className="mt-6 space-y-5">
              {meta.faq.map((item) => (
                <div key={item.q} className="rounded-xl border border-border bg-card p-5 md:p-6">
                  <dt className="text-sm font-semibold text-foreground md:text-base">{item.q}</dt>
                  <dd className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.a}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        {/* ---------------------------------------------------------------
            Locality cross-links. Slugs resolve to /pune/<slug> (SVC-498).
            Harmless if they 404 during local dev — Agent A is shipping
            those pages in parallel.
            --------------------------------------------------------------- */}
        {localities.length > 0 && (
          <section className="mt-12">
            <h2 className="text-2xl font-bold tracking-[-0.02em] text-foreground md:text-3xl">
              {meta.name} in your locality
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              Current serviceable areas in Pune:
            </p>
            <ul className="mt-6 grid gap-3 sm:grid-cols-2">
              {localities.map((loc) => (
                <li key={loc.slug}>
                  <a
                    href={`/pune/${loc.slug}`}
                    onClick={() =>
                      trackEvent("service_locality_click", {
                        service: meta.slug,
                        locality: loc.slug,
                      })
                    }
                    className="focus-inset group flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3 text-sm font-semibold text-foreground transition-all hover:-translate-y-0.5 hover:border-primary/35 hover:text-primary"
                  >
                    <span className="inline-flex items-center gap-2">
                      <MapPin className="h-4 w-4 text-primary" aria-hidden />
                      {meta.name} in {loc.name}
                    </span>
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* ---------------------------------------------------------------
            CTA. Deep-link with ?service=<slug> is received by SVC-502
            app-side (sibling agent).
            --------------------------------------------------------------- */}
        <aside className="mt-14 rounded-2xl border border-primary/20 bg-primary/5 p-7 text-center md:p-10">
          <h2 className="text-xl font-bold text-foreground md:text-2xl">
            Book {meta.name.toLowerCase()} in minutes
          </h2>
          <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">
            Install the EazyServ app, confirm your locality and a KYC-verified professional is on
            the way.
          </p>
          <a
            href={`/download?service=${encodeURIComponent(meta.slug)}`}
            onClick={() =>
              trackEvent("service_cta_click", { service: meta.slug, target: "download" })
            }
            className="focus-inset group mt-6 inline-flex items-center justify-center rounded-xl bg-primary px-6 py-3 text-base font-semibold text-primary-foreground shadow-md shadow-primary/20 transition-all hover:shadow-lg hover:shadow-primary/30 hover:brightness-110"
          >
            Download the app
            <ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </a>
        </aside>
      </article>

      {/*
        Typography for the per-service body. Scoped to .service-prose so
        the surrounding shell (hero, lists, FAQ cards) is unaffected. Same
        token set as BlogPost's .prose-marketing so the two surfaces share
        a visual rhythm.
      */}
      <style>{`
        .service-prose {
          font-size: 1.0625rem;
          line-height: 1.75;
          color: var(--foreground);
        }
        .service-prose > :first-child { margin-top: 0; }
        .service-prose h2 {
          margin-top: 2.5rem;
          margin-bottom: 1rem;
          font-size: 1.5rem;
          font-weight: 700;
          letter-spacing: -0.02em;
          color: var(--foreground);
        }
        .service-prose h3 {
          margin-top: 2rem;
          margin-bottom: 0.75rem;
          font-size: 1.25rem;
          font-weight: 600;
          color: var(--foreground);
        }
        .service-prose p {
          margin-top: 1.25rem;
          margin-bottom: 0;
          color: var(--muted-foreground);
        }
        .service-prose p strong,
        .service-prose li strong { color: var(--foreground); font-weight: 600; }
        .service-prose ul,
        .service-prose ol { margin-top: 1.25rem; padding-left: 1.5rem; }
        .service-prose ul { list-style: disc; }
        .service-prose ol { list-style: decimal; }
        .service-prose li {
          margin-top: 0.5rem;
          color: var(--muted-foreground);
        }
        .service-prose li::marker { color: var(--primary); }
        .service-prose a {
          color: var(--primary);
          text-decoration: underline;
          text-decoration-thickness: 1px;
          text-underline-offset: 3px;
        }
        .service-prose a:hover { filter: brightness(1.15); }
      `}</style>
    </ServiceLayout>
  );
}

export function ServiceLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-[32rem]">
        <div className="absolute left-1/2 top-[-8rem] h-[32rem] w-[32rem] -translate-x-1/2 rounded-full bg-primary/15 blur-3xl" />
      </div>

      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-6 py-4">
          <a
            href="/"
            className="inline-flex items-center gap-2 text-sm font-semibold text-foreground transition-colors hover:text-primary"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            eazyserv.com
          </a>
          <a
            href="/download"
            className="focus-inset inline-flex items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-sm transition-all hover:shadow-md hover:brightness-110"
          >
            Download
          </a>
        </div>
      </header>

      <main>{children}</main>

      <footer className="border-t border-border/60 py-10">
        <div className="mx-auto max-w-3xl px-6 text-center text-xs text-muted-foreground">
          © {new Date().getFullYear()} EazyServ Technologies India Private Limited
        </div>
      </footer>
    </div>
  );
}

function ServiceBodySkeleton() {
  return (
    <div className="min-h-[30vh] text-sm text-muted-foreground" aria-live="polite">
      Loading service details…
    </div>
  );
}
