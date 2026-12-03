/**
 * Locality page registry (SVC-498).
 *
 * Merges each locality's metadata (./locality-meta.ts) with its
 * lazy-loaded React component. Metadata is kept separate so the Vite
 * marketing config can import it at build time without pulling in
 * React.lazy — see ./locality-meta.ts for the longer rationale (same
 * split as blog/post-meta.ts).
 *
 * Lazy-loaded per-slug so adding a locality doesn't grow the
 * /pune index chunk, and the shared LocalityPage shell can render
 * while the content component streams in.
 */
import { lazy, type LazyExoticComponent, type ComponentType } from "react";

import { LOCALITY_META, type LocalityMeta } from "./locality-meta";

export type { LocalityMeta, ServiceSlug } from "./locality-meta";

type LocalityEntry = LocalityMeta & {
  // Lazy so one locality failing to compile doesn't block the index
  // from loading, and /pune doesn't drag every locality's prose.
  Component: LazyExoticComponent<ComponentType>;
};

// Component imports are declared per-slug so Vite's static analysis
// can split them into their own chunks. A dynamic string in `import()`
// disables that split and ships every locality in one bundle.
const COMPONENTS: Record<string, LazyExoticComponent<ComponentType>> = {
  baner: lazy(() => import("./pune-baner")),
  kothrud: lazy(() => import("./pune-kothrud")),
  "viman-nagar": lazy(() => import("./pune-viman-nagar")),
  hinjewadi: lazy(() => import("./pune-hinjewadi")),
  wakad: lazy(() => import("./pune-wakad")),
  aundh: lazy(() => import("./pune-aundh")),
  "koregaon-park": lazy(() => import("./pune-koregaon-park")),
  kharadi: lazy(() => import("./pune-kharadi")),
};

export const LOCALITIES: readonly LocalityEntry[] = LOCALITY_META.map((meta) => {
  const Component = COMPONENTS[meta.slug];
  if (!Component) {
    throw new Error(
      `Locality registry: no React component registered for slug "${meta.slug}". ` +
        `Add it to COMPONENTS in src/marketing/localities/registry.ts.`,
    );
  }
  return { ...meta, Component };
});

export function getLocalityBySlug(slug: string): LocalityEntry | undefined {
  return LOCALITIES.find((l) => l.slug === slug);
}
