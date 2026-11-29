/**
 * Blog post registry (SVC-378 Phase 5).
 *
 * Merges each post's metadata (./post-meta.ts) with its lazy-loaded React
 * component. The metadata lives in a separate file so the Vite marketing
 * config can import it at build time without pulling in React.lazy — see
 * ./post-meta.ts for the longer rationale.
 *
 * A manual map of slug → metadata + React component instead of an MDX
 * build pipeline. Rationale:
 *   - MDX would need @mdx-js/rollup (~40 KB raw) + vite plugin + a few
 *     deps. Each one is a package.json edit, which is a shared-primitive
 *     touch — Run 03 is actively iterating on package.json for Storybook,
 *     so adding deps now means a coordinated rebase.
 *   - Beta-stage posts are authored by the founders, not a content team.
 *     They can author a .tsx just as easily as .mdx, and the review gates
 *     (lint + prettier + tsc) get stricter not laxer.
 *   - Lazy-loaded via React.lazy per-post, so adding a post doesn't
 *     grow the blog-index chunk.
 *
 * Graduating to MDX later: swap this file's shape for a `import.meta.glob`
 * over `./posts/*.mdx`, add the plugin, no change to BlogIndex/BlogPost
 * components.
 */
import { lazy, type LazyExoticComponent, type ComponentType } from "react";

import { POST_META, type PostMeta } from "./post-meta";

export type { PostMeta } from "./post-meta";

type PostEntry = PostMeta & {
  // Lazy so one post failing to compile doesn't block the blog from
  // loading, and so first-load of /blog doesn't drag every post's text.
  Component: LazyExoticComponent<ComponentType>;
};

// Component imports are declared per-slug here so Vite's static analysis
// can split them into their own chunks. A dynamic string in `import()`
// disables that split and ships every post in one bundle.
const COMPONENTS: Record<string, LazyExoticComponent<ComponentType>> = {
  "why-pune": lazy(() => import("./posts/why-pune")),
};

export const POSTS: readonly PostEntry[] = POST_META.map((meta) => {
  const Component = COMPONENTS[meta.slug];
  if (!Component) {
    throw new Error(
      `Blog registry: no React component registered for slug "${meta.slug}". ` +
        `Add it to COMPONENTS in src/marketing/blog/registry.ts.`,
    );
  }
  return { ...meta, Component };
});

export function getPostBySlug(slug: string): PostEntry | undefined {
  return POSTS.find((p) => p.slug === slug);
}
