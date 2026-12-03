/**
 * Service-detail page registry (SVC-502).
 *
 * Merges each service's metadata (./service-meta.ts) with its lazy-loaded
 * React component. The metadata lives in a separate file so the Vite
 * marketing config can import it at build time without pulling in
 * React.lazy — see ./service-meta.ts for the rationale.
 *
 * A manual map of slug → component instead of a dynamic `import()` so
 * Vite's static analysis can split each service into its own chunk. A
 * dynamic string in `import()` disables that split and ships every
 * service page in one bundle.
 */
import { lazy, type LazyExoticComponent, type ComponentType } from "react";

import { SERVICE_META, type ServiceMeta } from "./service-meta";

export type { ServiceMeta, ServiceFaq } from "./service-meta";

type ServiceEntry = ServiceMeta & {
  // Lazy so one page failing to compile doesn't block /services from
  // loading, and so first-load of the services index doesn't drag every
  // service body into one chunk.
  Component: LazyExoticComponent<ComponentType>;
};

const COMPONENTS: Record<string, LazyExoticComponent<ComponentType>> = {
  "home-deep-cleaning": lazy(() => import("./pages/home-deep-cleaning")),
  "ac-service": lazy(() => import("./pages/ac-service")),
  "appliance-repair": lazy(() => import("./pages/appliance-repair")),
  plumbing: lazy(() => import("./pages/plumbing")),
  electrical: lazy(() => import("./pages/electrical")),
  salon: lazy(() => import("./pages/salon")),
};

export const SERVICES: readonly ServiceEntry[] = SERVICE_META.map((meta) => {
  const Component = COMPONENTS[meta.slug];
  if (!Component) {
    throw new Error(
      `Service registry: no React component registered for slug "${meta.slug}". ` +
        `Add it to COMPONENTS in src/marketing/services/registry.ts.`,
    );
  }
  return { ...meta, Component };
});

export function getServiceBySlug(slug: string): ServiceEntry | undefined {
  return SERVICES.find((s) => s.slug === slug);
}
