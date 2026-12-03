/**
 * Per-route metadata for the marketing SPA.
 *
 * Every route is served from the same index.marketing.html, so without
 * this every URL shares the homepage's <title>, description and canonical.
 * That is why /download was indistinguishable from / to a crawler:
 * identical title, identical canonical, so Google sees one page duplicated
 * rather than two pages.
 *
 * TWO CONSUMERS
 *   1. `vite.marketing.config.ts` calls `buildRouteMeta(path)` at build
 *      time to bake per-route <title>/og tags into each emitted HTML
 *      shell (SVC-499). That's what fixes WhatsApp/LinkedIn previews
 *      and makes blog posts indexable as distinct pages — scrapers that
 *      don't run JS get the right meta without evaluating React.
 *   2. `main.tsx` calls `applyRouteMeta()` on mount for the same reason,
 *      kept as a defence against cases where a route is reached through
 *      client-side navigation (none today, but if one is ever added a
 *      silent drift between `document.head` and the static shell would
 *      be hard to notice).
 *
 * Both paths resolve identical values via `buildRouteMeta()` so a single
 * definition is the only source of truth.
 */

import { getPostMetaBySlug } from "./blog/post-meta";
import { getLocalityMetaBySlug } from "./localities/locality-meta";
import { getServiceMetaBySlug } from "./services/service-meta";

export const SITE = "https://eazyserv.com";

export type RouteMeta = {
  title: string;
  description: string;
  /** Path only. Combined with SITE to form the absolute canonical. */
  canonicalPath: string;
  /** Keep the page out of the index — used for the not-found view. */
  noindex?: boolean;
};

export const ROUTE_META: Record<string, RouteMeta> = {
  "/": {
    title: "EazyServ — Home Services at Your Doorstep in Pune",
    description:
      "Book verified professionals for cleaning, plumbing, electrical, and salon services in Pune. Transparent pricing, doorstep OTP verification.",
    canonicalPath: "/",
  },
  "/download": {
    title: "Download the EazyServ App — Android & iPhone | Pune",
    description:
      "Get the EazyServ app to book home services in Pune. Direct Android download, plus an install guide for iPhone.",
    canonicalPath: "/download",
  },
  "/blog": {
    title: "The EazyServ blog — notes from building in public, in Pune",
    description:
      "Honest updates, mistakes, and the occasional win as we build a home-services marketplace for Pune.",
    canonicalPath: "/blog",
  },
  "/status": {
    title: "System status — EazyServ",
    description:
      "What's working and what isn't on EazyServ. We post incidents here, even partial ones.",
    canonicalPath: "/status",
  },
  "/pune": {
    title: "Home Services in Pune by Locality | EazyServ",
    description:
      "Deep cleaning, AC service, plumbing, electrical, appliance repair and in-home salon in Pune — by neighbourhood. Verified pros, transparent pricing.",
    canonicalPath: "/pune",
  },
  "/services": {
    title: "Our services — EazyServ Pune",
    description:
      "Every service EazyServ offers in Pune, detailed: what's included, how long it takes, and who shows up. KYC-verified professionals, transparent pricing.",
    canonicalPath: "/services",
  },
};

export const NOT_FOUND_META: RouteMeta = {
  title: "Page not found — EazyServ",
  description: "That page doesn't exist. Head back to the EazyServ home page.",
  canonicalPath: "/",
  noindex: true,
};

/**
 * Pure path → RouteMeta resolver. No DOM, no window, safe to call from
 * Node (build time) or the browser (runtime).
 *
 * The routing rules here must stay in step with `main.tsx`'s switch —
 * if that recognises a URL as /download or a blog post, this must
 * resolve the same meta. A mismatch would produce a page that renders
 * one route's content under another route's <head>.
 */
export function buildRouteMeta(pathname: string): RouteMeta {
  // Normalise to the same forms `main.tsx` tests against so one list
  // of edge cases covers both.
  const path = pathname || "/";

  if (path === "/" || path === "" || path === "/index.html" || path === "/index.marketing.html") {
    return ROUTE_META["/"];
  }
  if (path === "/download" || path === "/download/") return ROUTE_META["/download"];
  if (path === "/blog" || path === "/blog/") return ROUTE_META["/blog"];
  if (path === "/status" || path === "/status/") return ROUTE_META["/status"];
  if (path === "/pune" || path === "/pune/") return ROUTE_META["/pune"];
  if (path === "/services" || path === "/services/") return ROUTE_META["/services"];

  const blogSlugMatch = path.match(/^\/blog\/([^/]+?)(?:\.html)?\/?$/);
  const blogSlug = blogSlugMatch && blogSlugMatch[1] !== "index" ? blogSlugMatch[1] : null;
  if (blogSlug) {
    const post = getPostMetaBySlug(blogSlug);
    if (post) {
      return {
        title: `${post.title} · EazyServ`,
        description: post.description,
        canonicalPath: `/blog/${post.slug}`,
      };
    }
  }

  // /pune/<slug> — SVC-498. Mirrors the blog resolver shape above so
  // build-time + runtime agree on a single answer, and so an unknown
  // slug falls through to NOT_FOUND_META (noindex) rather than leaking
  // a soft-404 under the homepage meta.
  const localitySlugMatch = path.match(/^\/pune\/([^/]+?)(?:\.html)?\/?$/);
  const localitySlug =
    localitySlugMatch && localitySlugMatch[1] !== "index" ? localitySlugMatch[1] : null;
  if (localitySlug) {
    const locality = getLocalityMetaBySlug(localitySlug);
    if (locality) {
      return {
        title: `Home Services in ${locality.name}, ${locality.city} | EazyServ`,
        description: locality.description,
        canonicalPath: `/pune/${locality.slug}`,
      };
    }
  }

  const serviceSlugMatch = path.match(/^\/services\/([^/]+?)(?:\.html)?\/?$/);
  const serviceSlug =
    serviceSlugMatch && serviceSlugMatch[1] !== "index" ? serviceSlugMatch[1] : null;
  if (serviceSlug) {
    const service = getServiceMetaBySlug(serviceSlug);
    if (service) {
      return {
        title: `${service.name} in Pune · EazyServ`,
        description: service.description,
        canonicalPath: `/services/${service.slug}`,
      };
    }
  }

  return NOT_FOUND_META;
}

/** Create the tag if it's missing, then set it. */
function setMeta(selector: string, create: () => HTMLElement, attr: string, value: string) {
  let el = document.head.querySelector(selector);
  if (!el) {
    el = create();
    document.head.appendChild(el);
  }
  el.setAttribute(attr, value);
}

export function applyRouteMeta(meta: RouteMeta) {
  document.title = meta.title;

  setMeta(
    'meta[name="description"]',
    () => Object.assign(document.createElement("meta"), { name: "description" }),
    "content",
    meta.description,
  );

  setMeta(
    'link[rel="canonical"]',
    () => Object.assign(document.createElement("link"), { rel: "canonical" }),
    "href",
    SITE + meta.canonicalPath,
  );

  // og:title/og:description matter for link previews, which are a real
  // channel here — WhatsApp shares of /download should not read as the
  // homepage.
  setMeta(
    'meta[property="og:title"]',
    () => {
      const el = document.createElement("meta");
      el.setAttribute("property", "og:title");
      return el;
    },
    "content",
    meta.title,
  );
  setMeta(
    'meta[property="og:url"]',
    () => {
      const el = document.createElement("meta");
      el.setAttribute("property", "og:url");
      return el;
    },
    "content",
    SITE + meta.canonicalPath,
  );

  // A static host cannot return a real 404 status for an unknown path —
  // Cloudflare's SPA fallback rewrites everything to index.html with a
  // 200. `noindex` is what actually keeps junk URLs out of the index; the
  // status code is cosmetic by comparison. Removed again on real routes so
  // it cannot leak between client-side navigations.
  const robots = document.head.querySelector('meta[name="robots"]');
  if (meta.noindex) {
    setMeta(
      'meta[name="robots"]',
      () => Object.assign(document.createElement("meta"), { name: "robots" }),
      "content",
      "noindex, follow",
    );
  } else if (robots) {
    robots.remove();
  }
}
