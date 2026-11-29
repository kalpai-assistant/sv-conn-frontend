/**
 * Blog post metadata, plain data only.
 *
 * Deliberately separate from `./registry.ts`: the registry couples each
 * post's metadata to a `React.lazy()` component import, which the Vite
 * marketing config cannot pull in at build time without dragging the
 * React runtime into the plugin's module graph.
 *
 * This file is the one place a new post's title / slug / date / OG
 * description are declared. `registry.ts` re-exports these merged with
 * the component, and `vite.marketing.config.ts` imports it directly to
 * (a) include each post in the sitemap and routingFiles pass, and (b)
 * bake per-post `<title>` / `<meta>` / og tags into the emitted HTML
 * shells so social scrapers that don't run JS (WhatsApp, LinkedIn,
 * most AI crawlers) render the real post preview instead of the
 * homepage boilerplate.
 */

export type PostMeta = {
  slug: string;
  title: string;
  subtitle: string;
  date: string;
  dateLabel: string;
  author: string;
  readMinutes: number;
  description: string;
};

export const POST_META: readonly PostMeta[] = [
  {
    slug: "why-pune",
    title: "Why we started EazyServ in Pune",
    subtitle:
      "On trust, doorsteps, and why a city of 7 million still asks for a plumber's number on WhatsApp.",
    date: "2026-11-24",
    dateLabel: "24 November 2026",
    author: "Vipul Rao, founder",
    readMinutes: 4,
    description:
      "Home services in Pune today still run on word-of-mouth phone numbers and hope. EazyServ is our attempt to replace that with verified professionals, upfront pricing, and a doorstep OTP you control.",
  },
];

export function getPostMetaBySlug(slug: string): PostMeta | undefined {
  return POST_META.find((p) => p.slug === slug);
}
