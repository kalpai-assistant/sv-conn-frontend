/**
 * Locality metadata, plain data only (SVC-498).
 *
 * Mirrors the rationale in `../blog/post-meta.ts`: the registry couples
 * each locality's metadata to a `React.lazy()` component import, which
 * the Vite marketing config cannot pull in at build time without
 * dragging the React runtime into the plugin's module graph.
 *
 * This file is the one place a new locality's slug / name / services
 * list / SEO description is declared. `registry.ts` re-exports these
 * merged with the per-locality React component, and
 * `vite.marketing.config.ts` imports it directly to (a) include each
 * locality in the sitemap + routingFiles pass, and (b) bake per-URL
 * <title> / <meta> / og tags into each emitted HTML shell so scrapers
 * that don't run JS get the right preview.
 *
 * Ops data note (per Vipul, SVC-498): copy stays honest-but-fuzzy —
 * no "X verified pros" numbers we can't evidence, no claims about
 * sub-area coverage we haven't confirmed. `trustSignals` are locality
 * cues (landmarks, apartment-cluster hints) rather than quantified
 * claims.
 */

/**
 * Service slugs that the locality pages cross-link to.
 *
 * Mirrors the set the sibling /services/<slug> pages (SVC-502) will
 * publish. If that PR renames a slug, the find here is one place to
 * update and the TS compiler will flag any locality that still
 * references the old slug.
 */
export type ServiceSlug =
  "home-deep-cleaning" | "ac-service" | "appliance-repair" | "plumbing" | "electrical" | "salon";

export type LocalityMeta = {
  slug: string;
  name: string;
  city: string;
  pinCode?: string;
  servicesSlugs: readonly ServiceSlug[];
  trustSignals: readonly string[];
  description: string;
};

export const LOCALITY_META: readonly LocalityMeta[] = [
  {
    slug: "baner",
    name: "Baner",
    city: "Pune",
    pinCode: "411045",
    servicesSlugs: ["home-deep-cleaning", "ac-service", "plumbing", "electrical"],
    trustSignals: [
      "High-rise apartments along Baner Road",
      "Close to Balewadi High Street",
      "Fast reach from Aundh and Pashan",
    ],
    description:
      "Book home services in Baner, Pune — deep cleaning, AC service, plumbing, and electrical. Verified EazyServ pros covering Baner Road, Balewadi and the Pashan-link corridor.",
  },
  {
    slug: "kothrud",
    name: "Kothrud",
    city: "Pune",
    pinCode: "411038",
    servicesSlugs: ["home-deep-cleaning", "plumbing", "electrical", "appliance-repair"],
    trustSignals: [
      "Dense residential pockets around Karve Road",
      "Short hop to MIT and Paud Road",
      "Mix of older buildings and newer towers",
    ],
    description:
      "Home services in Kothrud, Pune — deep cleaning, plumbing, electrical and appliance repair. EazyServ pros covering Karve Road, Paud Road and the Mayur Colony side.",
  },
  {
    slug: "viman-nagar",
    name: "Viman Nagar",
    city: "Pune",
    pinCode: "411014",
    servicesSlugs: ["home-deep-cleaning", "ac-service", "salon", "appliance-repair"],
    trustSignals: [
      "Walking distance to Phoenix Marketcity",
      "Apartment clusters near Symbiosis",
      "Close to Pune airport",
    ],
    description:
      "Book home services in Viman Nagar, Pune — deep cleaning, AC service, in-home salon and appliance repair. EazyServ pros around Phoenix Marketcity and Symbiosis.",
  },
  {
    slug: "hinjewadi",
    name: "Hinjewadi",
    city: "Pune",
    pinCode: "411057",
    servicesSlugs: ["home-deep-cleaning", "ac-service", "plumbing", "appliance-repair"],
    trustSignals: [
      "IT-park residential belt (Phase 1, 2, 3)",
      "Apartment-first neighbourhood",
      "Weekend-heavy demand window",
    ],
    description:
      "Home services in Hinjewadi, Pune — deep cleaning, AC service, plumbing and appliance repair for the IT-park residential belt (Phase 1, 2 and 3).",
  },
  {
    slug: "wakad",
    name: "Wakad",
    city: "Pune",
    pinCode: "411057",
    servicesSlugs: ["home-deep-cleaning", "ac-service", "plumbing", "electrical"],
    trustSignals: [
      "Dense rental market around Datta Mandir",
      "Short reach from Hinjewadi IT park",
      "Mix of 2-BHK towers and row houses",
    ],
    description:
      "Book home services in Wakad, Pune — deep cleaning, AC service, plumbing and electrical. EazyServ pros covering Datta Mandir, Kaspate Wasti and the Hinjewadi-link side.",
  },
  {
    slug: "aundh",
    name: "Aundh",
    city: "Pune",
    pinCode: "411007",
    servicesSlugs: ["home-deep-cleaning", "salon", "plumbing", "appliance-repair"],
    trustSignals: [
      "Established residential belt near D-Mart",
      "Short hop to Baner and University Road",
      "Older society buildings alongside newer flats",
    ],
    description:
      "Home services in Aundh, Pune — deep cleaning, in-home salon, plumbing and appliance repair. EazyServ pros around ITI Road, D-Mart and the Parihar Chowk side.",
  },
  {
    slug: "koregaon-park",
    name: "Koregaon Park",
    city: "Pune",
    pinCode: "411001",
    servicesSlugs: ["home-deep-cleaning", "salon", "ac-service", "plumbing"],
    trustSignals: [
      "Central lanes between North Main Road and Boat Club Road",
      "Bungalows and boutique apartment complexes",
      "Short reach from Kalyani Nagar",
    ],
    description:
      "Book home services in Koregaon Park, Pune — deep cleaning, in-home salon, AC service and plumbing. EazyServ pros covering North Main Road, Lane 7 and the Boat Club side.",
  },
  {
    slug: "kharadi",
    name: "Kharadi",
    city: "Pune",
    pinCode: "411014",
    servicesSlugs: ["home-deep-cleaning", "ac-service", "plumbing", "appliance-repair"],
    trustSignals: [
      "EON IT Park residential catchment",
      "Newer high-rise clusters along Nagar Road",
      "Short reach from Viman Nagar",
    ],
    description:
      "Home services in Kharadi, Pune — deep cleaning, AC service, plumbing and appliance repair. EazyServ pros covering EON IT Park, Nagar Road and the Chandan Nagar side.",
  },
];

export function getLocalityMetaBySlug(slug: string): LocalityMeta | undefined {
  return LOCALITY_META.find((l) => l.slug === slug);
}
