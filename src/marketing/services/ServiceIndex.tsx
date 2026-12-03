/**
 * Service index at /services (SVC-502).
 *
 * Lists every shipped service page with a one-line blurb. Deliberately
 * minimal — mirrors BlogIndex. Grows as more service pages ship (SVC-502
 * phase 1 ships 6 of the 16 home-grid cards).
 */
import { ArrowRight, Clock, MapPin } from "lucide-react";

import { trackEvent } from "../analytics";
import { ServiceLayout } from "./ServicePage";
import { SERVICES } from "./registry";

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rem = minutes % 60;
  if (rem === 0) return `${hours} hr`;
  return `${hours} hr ${rem} min`;
}

export function ServiceIndex() {
  return (
    <ServiceLayout>
      <section className="mx-auto max-w-3xl px-6 py-14 md:py-20">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">
          Our services
        </p>
        <h1 className="mt-4 text-4xl font-extrabold tracking-[-0.02em] text-foreground md:text-5xl">
          What EazyServ does, in detail.
        </h1>
        <p className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground">
          A page per service — exactly what's included, what isn't, how long it takes, and who
          shows up. More pages added as we expand each category.
        </p>

        <ul className="mt-14 space-y-6">
          {SERVICES.map((service) => (
            <li key={service.slug}>
              <a
                href={`/services/${service.slug}`}
                onClick={() =>
                  trackEvent("service_index_click", { service: service.slug })
                }
                className="group block rounded-2xl border border-border bg-card p-6 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-[0_18px_40px_-12px_color-mix(in_oklab,var(--primary)_18%,transparent)] md:p-7"
              >
                <h2 className="text-2xl font-semibold text-foreground transition-colors group-hover:text-primary md:text-3xl">
                  {service.name}
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground md:text-base">
                  {service.shortBlurb}
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-primary" aria-hidden />
                    Pune
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-primary" aria-hidden />
                    Typically {formatDuration(service.typicalDurationMinutes)}
                  </span>
                </div>
                <p className="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-primary">
                  See details
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </p>
              </a>
            </li>
          ))}
        </ul>
      </section>
    </ServiceLayout>
  );
}
