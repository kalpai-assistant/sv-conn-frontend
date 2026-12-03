/**
 * Service-detail page metadata, plain data only (SVC-502).
 *
 * Mirrors `src/marketing/blog/post-meta.ts` — separated from `./registry.ts`
 * so `vite.marketing.config.ts` can import it at build time without dragging
 * React.lazy into the plugin's module graph. That lets each service URL
 * appear in the sitemap and get its own pre-rendered HTML shell with the
 * right `<title>` / og tags baked in, so social scrapers that don't run JS
 * (WhatsApp, LinkedIn, most AI crawlers) render the real service preview.
 *
 * SHAPE DELIBERATELY FORWARD-COMPATIBLE
 * Fields that are known blockers today are NOT part of the shape:
 *   - `priceFromINR` / `priceToINR` — hero price badge is on hold per Vipul;
 *     SVC-406 (marketplace pricing) will add them. Don't add now or the
 *     empty values will leak into the hero as "₹—".
 *   - `heroPhoto` — before/after photography is blocked on SVC-401. Vipul
 *     OK'd shipping a page without hero art; add a `heroPhoto?: string`
 *     field here once the shoot lands.
 *
 * Adding either later is a one-line optional-field change and a template
 * edit — no consumer breakage.
 */

export type ServiceFaq = {
  q: string;
  a: string;
};

export type ServiceMeta = {
  /** URL slug — the `/services/<slug>` segment. Stable contract. */
  slug: string;
  /** Display name — must match the home-grid card so grid→page is coherent. */
  name: string;
  /**
   * Optional Lucide icon identifier (string key). Resolved by `ServicePage`
   * from a local map; kept as a string here so the meta file doesn't import
   * from `lucide-react` and can be read by the Vite plugin at build time.
   */
  icon?: string;
  /** One-sentence summary shown under the hero. */
  shortBlurb: string;
  /** What is included in the base rate. */
  included: readonly string[];
  /**
   * What is explicitly NOT in the base rate — parts, consumables, extra
   * trips. Pairs with the parts-separate caveat in `refund.md` §5.
   */
  excluded: readonly string[];
  /** Typical on-site duration, in minutes. */
  typicalDurationMinutes: number;
  /** Prep checklist the customer should do before the pro arrives. */
  prepNotes?: readonly string[];
  /** 3–5 service-specific FAQs. */
  faq: readonly ServiceFaq[];
  /**
   * Which Pune locality pages this service should cross-link to. Slugs only;
   * `ServicePage` renders them as `/pune/<slug>` links. Sibling SVC-498
   * ships the locality pages themselves.
   */
  localitiesSlugs?: readonly string[];
  /** Meta description for `<head>`. */
  description: string;
};

/**
 * Localities Agent A is shipping under SVC-498. Kept in one list so every
 * service entry below can pull a default slice without duplicating names.
 */
const DEFAULT_LOCALITIES: readonly string[] = [
  "baner",
  "kothrud",
  "viman-nagar",
  "hinjewadi",
] as const;

export const SERVICE_META: readonly ServiceMeta[] = [
  {
    slug: "home-deep-cleaning",
    name: "Home Deep Cleaning",
    icon: "SprayCan",
    shortBlurb:
      "A full-home scrub by a KYC-verified crew — kitchen degrease, bathroom descale, dusting and mopping included.",
    included: [
      "Kitchen: counters, stovetop, chimney exterior, cabinet fronts",
      "Bathrooms: tile descale, fittings, exhaust grill, floor scrub",
      "Living + bedrooms: dusting, cobweb removal, floor mopping",
      "Windows, grills and balcony sweep",
      "All eco-safe cleaning agents brought by the crew",
    ],
    excluded: [
      "Sofa shampooing, carpet cleaning — book as a separate service",
      "Pest control, termite treatment",
      "Heavy moving of furniture or appliances",
      "Garbage disposal beyond a standard bin bag",
    ],
    typicalDurationMinutes: 240,
    prepNotes: [
      "Clear kitchen counters and bathroom shelves of personal items",
      "Keep pets in one closed room while the crew works",
      "Ensure running water and a working power point are available",
    ],
    faq: [
      {
        q: "How many people show up?",
        a: "A 2–3 person crew for a 2BHK, scaled up for larger homes. The booking screen confirms the crew size before you pay.",
      },
      {
        q: "Do you move heavy furniture?",
        a: "Light shifting (dining chairs, side tables) is included. Beds, almirahs and large sofas stay in place — we clean around and under where reachable.",
      },
      {
        q: "What if I'm not happy with a room?",
        a: "Flag it before the crew leaves and they will redo it. Complaints after the crew leaves fall under our refund policy; see the Refund page for the exact window.",
      },
      {
        q: "Are the cleaning agents safe for kids and pets?",
        a: "The crew carries eco-safe, low-residue products by default. If you want a specific brand or unscented option, add a note when booking.",
      },
    ],
    localitiesSlugs: DEFAULT_LOCALITIES,
    description:
      "Book a KYC-verified home deep cleaning crew in Pune. Kitchen, bathrooms, dusting and mopping — transparent pricing before you confirm.",
  },
  {
    slug: "ac-service",
    name: "AC Service & Repair",
    icon: "AirVent",
    shortBlurb:
      "Split and window AC service, gas top-up and repair — by a professional who carries pressure gauges, not a toolkit from a bicycle.",
    included: [
      "Indoor and outdoor unit cleaning (coils, blower, drain)",
      "Filter wash and refit",
      "Gas pressure check with a manifold gauge",
      "Fault diagnosis and estimate before any repair",
      "Standard wall-mount service tools and safety gear",
    ],
    excluded: [
      "Refrigerant gas top-up — billed by weight at market rate",
      "Compressor, PCB or capacitor replacement — quoted after diagnosis",
      "Installation, uninstallation, or relocation of the unit",
      "Scaffolding for upper-floor outdoor units in open balconies",
    ],
    typicalDurationMinutes: 60,
    prepNotes: [
      "Clear a 1m radius around both indoor and outdoor units",
      "Keep the AC switched off for 15 minutes before the appointment",
      "Note any error codes or recent symptoms to share with the pro",
    ],
    faq: [
      {
        q: "What if the issue is deeper than a service can fix?",
        a: "The pro will diagnose and share an itemised estimate before touching anything chargeable. You can decline the repair and only pay the visit charge.",
      },
      {
        q: "Do you handle all AC brands?",
        a: "Yes — split and window ACs across the major Indian and imported brands. Compressor-level work on inverter units may need brand-authorised parts; we flag it in the estimate.",
      },
      {
        q: "Is gas top-up included?",
        a: "No. If the pressure check shows a leak or low gas, refrigerant is billed by weight. You see the quantity and rate before we start.",
      },
      {
        q: "How often should an AC be serviced?",
        a: "Once before summer, once before monsoon is the Pune norm. Dustier balconies or near-highway homes may need an extra round.",
      },
    ],
    localitiesSlugs: DEFAULT_LOCALITIES,
    description:
      "AC service and repair in Pune — split, window, inverter. Clean coils, gas check, upfront estimate. KYC-verified professionals.",
  },
  {
    slug: "appliance-repair",
    name: "Appliance Repair",
    icon: "WashingMachine",
    shortBlurb:
      "Washing machine, fridge, microwave, dishwasher — diagnosed and quoted on the spot, not after the pro has walked off with your money.",
    included: [
      "On-site diagnosis of the reported fault",
      "Standard repair tools, multimeter, cleaning materials",
      "Itemised estimate before any chargeable repair",
      "Labour for the fix once you approve the quote",
    ],
    excluded: [
      "Replacement parts — billed at the quoted rate, not bundled",
      "Pickup and workshop service for a non-repairable unit",
      "Water or power line changes beyond what the appliance needs",
      "Warranty service on units under manufacturer warranty — go to the brand first",
    ],
    typicalDurationMinutes: 60,
    prepNotes: [
      "Keep the appliance plugged in and accessible",
      "Have the brand and model number handy (back sticker)",
      "Describe the exact symptom — noise, leak, error code — when booking",
    ],
    faq: [
      {
        q: "What if the appliance can't be fixed on site?",
        a: "The pro will tell you upfront and either suggest an authorised workshop or a replacement. You only pay the visit charge in that case.",
      },
      {
        q: "Do you handle refrigerator gas issues?",
        a: "Yes, basic refrigerator cooling faults including gas top-up. Sealed-system compressor swaps need workshop tooling and are quoted separately.",
      },
      {
        q: "Will the pro have the spare part on hand?",
        a: "Common parts for mainstream brands are usually carried. Brand-specific or inverter-board parts may need a follow-up visit once sourced.",
      },
      {
        q: "Is there a guarantee on the repair?",
        a: "A short revisit window applies if the same fault recurs after service. The exact terms are in our refund policy.",
      },
    ],
    localitiesSlugs: DEFAULT_LOCALITIES,
    description:
      "Appliance repair in Pune — washing machine, fridge, microwave, dishwasher. On-site diagnosis, upfront quote, KYC-verified professionals.",
  },
  {
    slug: "plumbing",
    name: "Plumbing",
    icon: "Wrench",
    shortBlurb:
      "Leaks, blockages, fitting swaps and bathroom fittings — by a licensed plumber who shows up with a pipe wrench, not a WhatsApp number.",
    included: [
      "On-site diagnosis of the plumbing fault",
      "Standard plumber's toolkit, Teflon tape, basic sealants",
      "Minor fixes under 15 minutes — bundled into the visit",
      "Itemised estimate for anything larger before work starts",
    ],
    excluded: [
      "Pipes, fittings, taps, valves, PVC parts — billed separately",
      "Civil work (breaking tiles, re-chasing walls) — quoted after survey",
      "Overhead tank cleaning — book as a dedicated service",
      "Borewell, pump motor or sewage line work — not in scope today",
    ],
    typicalDurationMinutes: 45,
    prepNotes: [
      "Turn off the main water valve if there's an active leak",
      "Clear the area under the sink or around the fitting",
      "Note whether the issue is one fixture or multiple — helps triage",
    ],
    faq: [
      {
        q: "What if the issue is deeper than expected?",
        a: "The plumber will stop and share a revised estimate before continuing. You can approve, defer or decline — you're never surprised by a bigger bill.",
      },
      {
        q: "Do you handle bathroom fittings too?",
        a: "Yes — tap, shower, health faucet and basin-cock swaps. Full bathroom renovations are a project, not a service call; ask us and we'll route you.",
      },
      {
        q: "Is there a visit charge if the job can't be done?",
        a: "Yes. The visit/inspection charge covers the pro's time and travel. It's shown on the booking screen before you confirm.",
      },
      {
        q: "Will the plumber get the parts?",
        a: "Common fittings are usually stocked. Specific brand or colour-matched parts may need a follow-up visit, with no extra visit charge.",
      },
    ],
    localitiesSlugs: DEFAULT_LOCALITIES,
    description:
      "Plumber in Pune — leaks, blockages, fittings, bathroom work. Licensed, KYC-verified, upfront quotes before any repair starts.",
  },
  {
    slug: "electrical",
    name: "Electrical Services",
    icon: "Zap",
    shortBlurb:
      "Switch and socket work, wiring faults, fan and light fitting — by a licensed electrician who respects a tripped MCB.",
    included: [
      "On-site diagnosis of the electrical fault",
      "Standard electrician's toolkit, tester, insulated tools",
      "Switch, socket and small-fitting swaps under 15 minutes",
      "Itemised estimate for anything larger before work starts",
    ],
    excluded: [
      "Wires, switches, sockets, MCBs, fans, lights — parts billed separately",
      "New wiring, rewiring or concealed conduit work — quoted after survey",
      "Inverter, UPS and solar system installation — not in scope today",
      "AC-related electrical work — book the AC Service page instead",
    ],
    typicalDurationMinutes: 45,
    prepNotes: [
      "Locate your main MCB panel — the pro will need access",
      "Keep the faulty circuit switched off at the mains",
      "Charge your phone — power may be down for 10–20 minutes during work",
    ],
    faq: [
      {
        q: "Will the electrician be licensed?",
        a: "Yes. Every professional clears KYC verification before taking a single job, and electrical work is restricted to pros who have cleared the electrical qualification check on our side.",
      },
      {
        q: "Can you fit a fan or chandelier?",
        a: "Yes — ceiling fans, pendant lights, wall-mounted fittings. Heavy or complex chandeliers may need two professionals; the booking screen flags it.",
      },
      {
        q: "What if my meter or mains is tripping repeatedly?",
        a: "The pro will trace the circuit and isolate the faulty load. If it's an upstream meter issue, that goes to your DISCOM (MSEDCL in Pune), not us.",
      },
      {
        q: "Is there a visit charge if the fault auto-clears?",
        a: "Yes. The visit/inspection charge covers the pro's time and travel, even if the fault resolves before they arrive.",
      },
    ],
    localitiesSlugs: DEFAULT_LOCALITIES,
    description:
      "Electrician in Pune — switches, sockets, fans, lights, wiring faults. Licensed and KYC-verified, upfront estimates before work.",
  },
  {
    slug: "salon",
    name: "Salon at Home",
    icon: "Flower2",
    shortBlurb:
      "Salon services at your doorstep — hair, skin, waxing, threading — in your own space with your own towels, if you prefer.",
    included: [
      "A trained beautician with the service's standard kit",
      "Disposable headbands, strips, spatulas, gloves — all single-use",
      "Pre-service sanitisation of the tools used",
      "Setup and cleanup — you don't deal with the mess",
    ],
    excluded: [
      "Advanced chemical services (keratin, colour, perm) — book separately",
      "Bridal and group bookings — ask us to route you to a dedicated service",
      "Products you want to keep (shampoo, serum) — these are workflow only",
      "Travel outside the serviced locality",
    ],
    typicalDurationMinutes: 75,
    prepNotes: [
      "Keep a clean towel, a stool, and space with good lighting ready",
      "Shampoo-first services: have a bathroom or basin accessible",
      "Mention allergies or sensitive skin when booking so the beautician preps for it",
    ],
    faq: [
      {
        q: "Are the tools sanitised?",
        a: "Single-use items (strips, spatulas, gloves, headbands) are opened in front of you. Metal tools are UV-sanitised between appointments, which the beautician can show you on request.",
      },
      {
        q: "Can I book multiple services in one visit?",
        a: "Yes. Add the services you want in the app and the total duration + price updates before you confirm.",
      },
      {
        q: "Will it be a woman beautician?",
        a: "Our salon-at-home service is women-only on both sides today. The men's grooming service is listed separately on the home page.",
      },
      {
        q: "What if I'm not satisfied with the service?",
        a: "Flag it before the beautician leaves. For post-service concerns, open the booking in-app and tap the support link — a real person reads every ticket.",
      },
    ],
    localitiesSlugs: DEFAULT_LOCALITIES,
    description:
      "Salon at home in Pune — hair, skin, waxing, threading. KYC-verified beauticians, single-use tools, booked in minutes.",
  },
] as const;

export function getServiceMetaBySlug(slug: string): ServiceMeta | undefined {
  return SERVICE_META.find((s) => s.slug === slug);
}
