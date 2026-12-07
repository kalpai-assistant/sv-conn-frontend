/**
 * Marketing homepage — served at eazyserv.com (apex + www).
 *
 * This is a public, unauthenticated page. No API calls, no auth, no service
 * worker, no push notifications — everything that lives on app.eazyserv.com
 * stays there. Its only jobs are:
 *
 *   1. Explain what EazyServ is in one screen.
 *   2. Send the visitor to the APK download page (/download).
 *   3. Link out to legal (/privacy, /terms, /refund) — those pages are
 *      shared with the app build and reachable on both domains.
 *
 * Design constraints, deliberately held:
 *
 * - Colours come only from the shared theme tokens in src/styles.css
 *   (primary / background / card / muted / border). That file is also the
 *   app's theme — never restyle it from here. Depth comes from opacity
 *   ramps on `primary`, not from new hues.
 * - No framer-motion. The app uses it, but this bundle is kept clear of
 *   the app's heavy deps; every transition here is plain CSS.
 * - No client router and no JS-driven scroll. Section anchors are real
 *   hrefs; smoothing is a CSS property set on <html> in
 *   index.marketing.html.
 * - The FAQ is <details>/<summary> rather than a Radix accordion, for the
 *   same bundle reason (and it works with JS disabled).
 */
import { useEffect, useRef, useState } from "react";
import {
  AirVent,
  ArrowRight,
  BadgeCheck,
  Bike,
  Bug,
  Building,
  Building2,
  CalendarCheck,
  Car,
  Cctv,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Droplets,
  Flower2,
  Hammer,
  Headphones,
  KeyRound,
  type LucideIcon,
  MapPin,
  Menu,
  Navigation,
  Paintbrush,
  RefreshCw,
  Scissors,
  ShieldCheck,
  Smartphone,
  Sofa,
  SprayCan,
  Umbrella,
  Users,
  Wallet,
  WashingMachine,
  Wrench,
  X,
  Zap,
} from "lucide-react";

import { trackEvent } from "./analytics";
import { Reveal } from "./Reveal";
import { FacebookIcon, InstagramIcon, LinkedInIcon, XIcon, YouTubeIcon } from "./SocialIcons";
import { ThemeToggle } from "./ThemeToggle";
import { useActiveSection, useScrolled } from "./use-nav-state";

// Every link on this page is a full navigation (no client router — this
// is a plain SPA entry, not TanStack Router). /download is mirrored on
// this marketing build so the CTA stays on the same domain; legal pages
// stay on the app subdomain because reviewers hit those URLs directly
// and mirroring them here would just be another thing to drift.
const APP_URL = "https://app.eazyserv.com";
const DOWNLOAD_URL = "/download";
const PRIVACY_URL = `${APP_URL}/privacy`;
const TERMS_URL = `${APP_URL}/terms`;
const REFUND_URL = `${APP_URL}/refund`;
const SUPPORT_EMAIL = "support@eazyserv.com";

// ---------------------------------------------------------------------------
// Social accounts — FILL IN `href` AS EACH ACCOUNT IS CREATED.
//
// `href` is the company's own profile URL and is the only field to edit.
// `home` is the platform's own homepage and exists purely as a placeholder
// target while `href` is empty, so the icons are clickable before the
// accounts exist. SocialRow prefers `href` and falls back to `home`, so
// pasting a profile URL into `href` swaps the destination with no other
// change.
//
// Do NOT guess a handle (e.g. instagram.com/eazyserv) as a stand-in. If
// someone else owns it, the footer sends customers to a stranger's profile.
// The platform homepage is the safe placeholder — it is never wrong, just
// not yet specific.
// ---------------------------------------------------------------------------
const SOCIALS = [
  // Instagram: the handle URL only. The share link this came from carried
  // `igsh` and `utm_source=qr` params, which identify a single QR scan
  // session — baking those into a site-wide link pollutes their analytics
  // and tells every visitor they arrived by scanning the same code.
  {
    name: "Instagram",
    href: "https://www.instagram.com/eazyserv",
    home: "https://www.instagram.com",
    Icon: InstagramIcon,
  },
  // Numeric profile.php URL because the page has no vanity username yet.
  // Valid, just unfriendly — swap this for facebook.com/<username> once a
  // username is claimed on the page.
  {
    name: "Facebook",
    href: "https://www.facebook.com/profile.php?id=61593274072168",
    home: "https://www.facebook.com",
    Icon: FacebookIcon,
  },
  { name: "X", href: "https://x.com/EazyServ", home: "https://x.com", Icon: XIcon },
  { name: "LinkedIn", href: "", home: "https://www.linkedin.com", Icon: LinkedInIcon },
  {
    name: "YouTube",
    href: "https://www.youtube.com/@EazyServ",
    home: "https://www.youtube.com",
    Icon: YouTubeIcon,
  },
];

// The list now follows the service banners the client commissioned, which
// is stronger evidence of what the business sells than the earlier list
// assembled from the company-profile PDF.
//
// Two consequences of that:
//   - EV repair and car wash are IN. They were previously cut on the
//     argument that vehicle work isn't a home service; the client has since
//     commissioned artwork for both, so the through-line is "at your
//     doorstep", not "inside the house".
//   - Smart Home Installation, Interior Maintenance, Home Sanitization,
//     Office Cleaning and Facility Management are OUT. No artwork, and
//     nothing anywhere evidences that they can be delivered. One line each
//     to restore if that changes.
//
// `photo` is a card crop from the client's photography (see
// brand/README.md). Fourteen of the sixteen have one. EV Bike & Car Repair
// and Car Wash still use crops from the older banner artwork, because the
// clean-photo batch has no shot for either — ask the client.
//
// ServicesGrid keeps the icon fallback for any entry without a `photo`, so
// a new service can be added before its artwork arrives without the grid
// looking broken.
//
// ⚠️ BREADTH vs BOOKABILITY still unresolved: src/lib/mock-data.ts exposes
// eight categories, and this grid advertises sixteen. If the real backend
// catalogue is smaller, split into "Available now" and "Coming soon"
// rather than letting customers hunt for something that isn't there. The
// line under the grid hedges on availability, which covers a grid but
// would not cover a page dedicated to one service.
type Service = {
  name: string;
  Icon: LucideIcon;
  photo?: string;
  // SVC-502: when present, this card is a real `<a href="/services/<slug>">`
  // link to the service-detail page. Absent → card stays a non-navigable
  // `<article>` (fallback behaviour before SVC-502). A new service gets a
  // page by (a) adding a matching entry in src/marketing/services/service-meta.ts
  // AND (b) adding the `slug` here. One without the other is intentional
  // dead weight, not a bug.
  slug?: string;
};

const SERVICES: Service[] = [
  // ORDER IS THE SHOP WINDOW. ServicesGrid is a carousel, so roughly the
  // first one or two cards are visible on a phone before anyone scrolls,
  // and autoplay reveals the rest only to whoever waits. The top of this
  // list is therefore what most visitors will ever see — reorder
  // deliberately, not alphabetically.
  //
  // Women's Salon & Spa sits at position 4 on purpose: without it the
  // opening run is all cleaning-and-repairs, and a visitor on a phone
  // would never see that EazyServ does beauty at all.
  //
  // SVC-502: six services carry a `slug` that points at a published
  // /services/<slug> page. The remaining ten have no page yet; those
  // cards stay non-navigable (visibly identical, just not a link).
  {
    name: "Home Deep Cleaning",
    Icon: SprayCan,
    photo: "/services/home-deep-cleaning.jpg",
    slug: "home-deep-cleaning",
  },
  {
    name: "AC Service & Repair",
    Icon: AirVent,
    photo: "/services/ac-service.jpg",
    slug: "ac-service",
  },
  {
    name: "Appliance Repair",
    Icon: WashingMachine,
    photo: "/services/appliance-repair.jpg",
    slug: "appliance-repair",
  },
  {
    name: "Women's Salon & Spa",
    Icon: Flower2,
    photo: "/services/women-salon-spa.jpg",
    slug: "salon",
  },
  { name: "Plumbing", Icon: Wrench, photo: "/services/plumbing.jpg", slug: "plumbing" },
  {
    name: "Electrical Services",
    Icon: Zap,
    photo: "/services/electrical.jpg",
    slug: "electrical",
  },
  { name: "Carpentry", Icon: Hammer, photo: "/services/carpentry.jpg" },
  { name: "Painting", Icon: Paintbrush, photo: "/services/painting.jpg" },
  // ---- reached by scrolling the carousel ----
  { name: "Men's Grooming", Icon: Scissors, photo: "/services/mens-grooming.jpg" },
  { name: "Waterproofing", Icon: Umbrella, photo: "/services/waterproofing.jpg" },
  { name: "Pest Control", Icon: Bug, photo: "/services/pest-control.jpg" },
  {
    name: "Furniture & Sofa Cleaning",
    Icon: Sofa,
    photo: "/services/furniture-sofa-cleaning.jpg",
  },
  { name: "RO & Water Purifier", Icon: Droplets, photo: "/services/ro-water-purifier.jpg" },
  { name: "CCTV & Festival Lights", Icon: Cctv, photo: "/services/cctv-festival-lights.jpg" },
  { name: "EV Bike & Car Repair", Icon: Bike, photo: "/services/ev-repair.jpg" },
  { name: "Car Wash & Interior Cleaning", Icon: Car, photo: "/services/car-wash.jpg" },
];

const STEPS = [
  {
    Icon: Smartphone,
    title: "Pick your service",
    desc: "Choose what you need and see the price up front — before anything is booked.",
  },
  {
    Icon: CalendarCheck,
    title: "Get matched",
    desc: "A KYC-verified professional near you accepts the job and heads over.",
  },
  {
    Icon: KeyRound,
    title: "Share your OTP",
    desc: "Work starts only once you hand over the doorstep code. You stay in control.",
  },
];

// Drawn from "Why Choose EazyServ" in the company profile, minus two
// claims that nothing in the product or src/legal/*.md backs up:
//
//   - "Same-Day Service Availability" — no evidence the dispatch flow can
//     promise this, and a beta with a thin provider pool will miss it.
//   - "Service Warranty (where applicable)" — refund.md §4 offers only a
//     possible free revisit, decided case by case. "Warranty" is a
//     stronger word than the policy supports.
//
// Put either back only once someone can point at the thing that makes it
// true. Everything below maps to shipped behaviour.
// SVC-378 Phase 2: cut 6→3.
//
// The audit flagged this row as a weak feature — six items in a 3×2 grid,
// mixed icon metaphors (ShieldCheck + Wallet + CreditCard + Navigation),
// and two claims that read as filler ("Real-time updates", "Customer
// support — A real person to talk to"). Three bold reasons > six soft ones.
//
// The three that stayed:
//  - Verified professionals — the trust-defining promise.
//  - Transparent pricing     — the primary objection-killer vs calling a
//                              plumber/electrician directly.
//  - Doorstep OTP            — the differentiator vs Urban Company / stock
//                              marketplace apps. Nobody else does this.
//
// Cut (not deleted — if a later copy pass wants them back, they're all
// honest and shipping-true, just not top-three strong):
//  - Secure digital payments (Razorpay) — undifferentiated; everyone has
//    this.
//  - Real-time updates — true but weak vs "Verified + OTP" story above.
//  - Customer support — soft in beta; revisit post-launch with concrete
//    first-response SLA.
const TRUST = [
  {
    Icon: ShieldCheck,
    title: "Verified professionals",
    desc: "Every professional clears KYC before taking a single job. We know who shows up at your door.",
  },
  {
    Icon: Wallet,
    // Careful: refund.md §1.2 reserves a visit/inspection charge and §5
    // charges for parts. An earlier draft here said "no call-out fees",
    // which the policy contradicts. Keep this to what you see up front.
    title: "Transparent pricing",
    desc: "You see the full price before you confirm. No bidding, no haggling, no surprise invoices.",
  },
  {
    Icon: BadgeCheck,
    title: "Doorstep OTP",
    desc: "Service begins only after you share the code in your app — proof the right person arrived.",
  },
];

// ---------------------------------------------------------------------------
// About / "who we are".
//
// Every claim below is traceable to src/legal/*.md — the registered entity
// name, the marketplace model, and the substitution promise all come from
// terms.md and privacy.md. Nothing here is invented.
//
// STILL TO FILL IN (do not guess these — they are facts about the company
// that only the founders can confirm):
//   - Year founded / "since 20XX"
//   - Registered office address, CIN and GST number
//   - Founder names or team size, if we want a human face on the page
// Add them here once confirmed; the layout already has room.
// ---------------------------------------------------------------------------
const ABOUT_FACTS = [
  {
    Icon: Building2,
    // Casing follows the company profile deck, which writes "EazyServ
    // Technologies India Private Limited" and gives the registered form as
    // EAZYSERV TECHNOLOGIES INDIA PRIVATE LIMITED. Indian registrations are
    // recorded in caps, so prose casing is presentation, not a legal fact —
    // src/legal/*.md happens to render it "Eazyserv", which is the same
    // name. Matching the company's own document.
    title: "EazyServ Technologies India Private Limited",
    desc: "Incorporated 9 July 2026 under the Companies Act, 2013.",
  },
  {
    Icon: MapPin,
    title: "Headquartered in Pune",
    desc: "Live in select localities today, opening up more across Maharashtra as we grow.",
  },
  {
    Icon: Users,
    title: "A marketplace, not an agency",
    desc: "We connect you with independent professionals — we don't employ them, and we verify every one.",
  },
  {
    Icon: RefreshCw,
    title: "You're never left waiting",
    desc: "If your assigned professional can't make it, we offer a replacement from our verified pool.",
  },
];

// Vision and mission, quoted from the company profile. These are stated
// goals, not claims about what already exists, which is why they are safe
// to publish while the product is still in beta — a visitor reads "aiming
// to" rather than "we have".
const VISION =
  "To become India's most trusted on-demand home services platform, by delivering exceptional customer experiences through technology and operational excellence.";

const MISSION = [
  { Icon: Wallet, text: "Deliver reliable home services at transparent prices." },
  { Icon: Users, text: "Empower local professionals with technology and business opportunities." },
  { Icon: ShieldCheck, text: "Ensure quality, safety and customer satisfaction." },
  { Icon: Building, text: "Build a platform that scales to cities across India." },
];

// CORE_VALUES row cut in SVC-378 Phase 3 — the audit flagged the six
// near-universal words ("Trust", "Quality", etc.) as filler carrying no
// customer-decisive weight. Not kept as dead code; `git log` recovers them
// if a future copy pass wants them back under a stronger framing.

// SVC-378 Phase 3: FAQ expanded from 4 → 9.
//
// Every answer traces back to a concrete source in the product (terms.md,
// refund.md, or shipped behaviour). Nothing invented:
//   - Pricing / parts  → refund.md §5
//   - Visit charge     → refund.md §1.2
//   - Replacement SP   → terms.md marketplace language + current dispatch
//   - KYC + verification → terms.md §(b), product state
//   - Payment methods  → cart.tsx (Razorpay + cash)
//   - OTP mechanism    → AuthFlow + cart booking path
//   - Beta coverage    → ops reality; don't promise what dispatch can't
//   - iOS install flow → /download Safari A2HS path
//   - Cancellation     → refund.md §1.2
//
// Deliberately NOT added (each has a reason):
//   - "Do you offer same-day service?" — dispatch can't honestly promise.
//   - "Is there a warranty?" — refund.md §4 only offers a possible free
//     revisit case-by-case; "warranty" is a stronger word than the policy
//     supports.
//   - "Can I tip the professional?" — shipped via QuickAddButton/tip tray
//     in the real app but marketing doesn't need to walk through it.
const FAQS = [
  {
    q: "Which areas do you serve?",
    a: "We're in beta across select localities in Pune and adding more each week. Open the app to check whether your PIN code is covered — if we're not there yet, the app tells you upfront.",
  },
  {
    q: "How is the price decided?",
    a: "You see the full service price before you confirm the booking — no bidding, no haggling, no surprise invoices. If your job needs parts or materials, those are charged separately. Our refund and cancellation policy sets out the full detail.",
  },
  {
    q: "What is the doorstep OTP?",
    a: "A short code shown in your app once a professional accepts your job. They can't start work until you share it, so you always know the right person turned up at the right time — and the professional knows they've arrived at the right door.",
  },
  {
    q: "How are your professionals verified?",
    a: "Every professional clears KYC verification before taking a single job — ID, address and background checks. We know who shows up at your door, and so do you.",
  },
  {
    q: "What if the professional can't make it?",
    a: "We offer a replacement from our verified pool. You're never left waiting with nobody assigned.",
  },
  {
    q: "How can I pay?",
    a: "UPI, credit or debit card, or netbanking through Razorpay — all secured in the app. Prefer cash? Pay the professional on completion instead.",
  },
  {
    q: "Can I cancel after booking?",
    a: "Yes. Cancellation is free before a professional is en route; once they've started heading to your address a small visit/inspection charge may apply. Our refund policy spells out the exact timing.",
  },
  {
    q: "Is there an iPhone app?",
    a: "Not yet. Android is available as a direct download today. EazyServ also runs on iPhone through Safari — the download page walks you through adding it to your home screen so it works just like a native app.",
  },
  {
    q: "What do I do if something goes wrong?",
    a: "Open the booking in your app and tap the support link, or email support@eazyserv.com. A real person reads every ticket — we're small enough that you reach us directly, and intend to stay that way through beta.",
  },
];

export function MarketingHome() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main>
        <Hero />
        <ServicesGrid />
        <HowItWorks />
        <BrandBand />
        <TrustBar />
        <About />
        <Faq />
        <CallToAction />
      </main>
      <Footer />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Header
// ---------------------------------------------------------------------------

const NAV_LINKS = [
  ["Services", "#services"],
  ["How it works", "#how-it-works"],
  ["Why us", "#why-us"],
  ["About", "#about"],
  ["FAQ", "#faq"],
  // SVC-378 Phase 5: blog lives at a real route, not an anchor. useActiveSection
  // stores the hash fragment without the "#" (e.g. "services"), so a value
  // starting with "/" cannot match any observed section id — the active-dot
  // code never highlights this link, which is the behaviour we want (the dot
  // tracks scroll position within the homepage, not navigation elsewhere).
  ["Blog", "/blog"],
] as const;

// Module-level so the reference is stable — useActiveSection re-subscribes
// its observer whenever this array changes identity.
const SECTION_IDS = NAV_LINKS.map(([, href]) => href.slice(1));

function Header() {
  // No "Open the app" CTA here on purpose. Beta is not publicly
  // signup-open, and sending visitors into an app they can't register for
  // reads worse than showing them nothing. Re-add it when signup opens.
  const [menuOpen, setMenuOpen] = useState(false);
  const scrolled = useScrolled();
  const activeSection = useActiveSection(SECTION_IDS);

  // Close on Escape. A menu you can only dismiss by tapping exactly the
  // right spot is a trap on mobile and unusable by keyboard.
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  // At the top the header dissolves into the hero; once scrolling starts it
  // earns its border, blur and a tighter height. The menu forces the solid
  // treatment — an open panel hanging off a transparent bar reads as broken.
  const solid = scrolled || menuOpen;

  return (
    <header
      className={`sticky top-0 z-50 transition-all duration-300 ${
        solid
          ? "border-b border-border/60 bg-background/85 backdrop-blur-md"
          : "border-b border-transparent bg-transparent"
      }`}
    >
      <div
        className={`mx-auto flex max-w-6xl items-center justify-between px-6 transition-all duration-300 ${
          solid ? "py-3" : "py-5"
        }`}
      >
        <a href="/" className="flex items-center gap-2">
          <BrandMark />
          <span className="text-lg font-extrabold tracking-tight text-foreground">EazyServ</span>
        </a>

        <nav className="hidden items-center gap-6 md:flex lg:gap-8">
          {NAV_LINKS.map(([label, href]) => {
            const isActive = activeSection === href.slice(1);
            return (
              <a
                key={href}
                href={href}
                aria-current={isActive ? "true" : undefined}
                className={`relative text-sm font-medium transition-colors ${
                  isActive ? "text-foreground" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {label}
                {/* Underline is a sibling span rather than a border so it can
                    scale from nothing without shifting the text baseline. */}
                <span
                  aria-hidden
                  className={`absolute -bottom-1.5 left-0 h-0.5 w-full origin-left rounded-full bg-primary transition-transform duration-300 ${
                    isActive ? "scale-x-100" : "scale-x-0"
                  }`}
                />
              </a>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          {/* Desktop-only — the mobile nav already has to earn the hamburger
              and a Download pill side by side; a third square icon there
              crowds the 375px-width header. Keyboard users on mobile can
              toggle via browser settings. */}
          <ThemeToggle className="hidden md:inline-flex" />

          <a
            href={DOWNLOAD_URL}
            onClick={() => trackEvent("download_cta_click", { source: "header" })}
            className="focus-inset inline-flex items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-sm transition-all hover:shadow-md hover:brightness-110"
          >
            Download
          </a>

          {/* Below md the nav above is hidden, which previously left every
              section anchor unreachable on a phone — the majority of this
              site's traffic. This button is the only way in. */}
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            className="focus-inset inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-card text-foreground transition-colors hover:bg-muted md:hidden"
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Kept mounted but collapsed so the open/close transition can run.
          `invisible` at zero height stops collapsed links being tabbable. */}
      <div
        id="mobile-nav"
        className={`overflow-hidden border-t border-border/60 bg-background/95 transition-all duration-300 ease-out md:hidden ${
          menuOpen ? "max-h-96 visible opacity-100" : "invisible max-h-0 opacity-0"
        }`}
      >
        <nav className="mx-auto flex max-w-6xl flex-col px-6 py-2">
          {NAV_LINKS.map(([label, href]) => (
            <a
              key={href}
              href={href}
              onClick={() => setMenuOpen(false)}
              className="border-b border-border/40 py-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              {label}
            </a>
          ))}
          {/* Theme toggle lives at the bottom of the mobile menu drawer,
              not next to Download — see rationale on the desktop toggle
              above for why we don't crowd the top bar on small screens. */}
          <div className="flex items-center justify-between py-3">
            <span className="text-sm font-medium text-muted-foreground">Theme</span>
            <ThemeToggle />
          </div>
        </nav>
      </div>
    </header>
  );
}

// ---------------------------------------------------------------------------
// Hero
// ---------------------------------------------------------------------------

/**
 * Hero (SVC-378 Phase 1 rewrite).
 *
 * The audit identified the hero as the single biggest Linear-tier gap:
 * previously typography-only on a flat wash, no visual anchor. Linear /
 * Rippling / Stripe all put a distinct visual element on first fold — a
 * product shot, a bespoke illustration, a diagram.
 *
 * Decision: the visual anchor IS the product. A stylized preview of a
 * booking card — exactly what the app shows mid-flow — sits in the right
 * column on desktop and stacks below the CTAs on mobile. This is the
 * "Linear hero" pattern (their hero shows their app) adapted to our
 * home-services context.
 *
 * Zero external asset. Pure Tailwind + lucide icons so there's nothing to
 * preload, nothing to 404, nothing to re-generate. The design-doc's
 * illustrated-direction (`svc-378-marketing-design.md` §6) stays open for
 * Phase 2+ if we later commission bespoke art; the service-card preview
 * doesn't block it.
 *
 * Layout: `grid-cols-1 lg:grid-cols-[1.1fr_1fr]` — text stays slightly
 * wider than the anchor at desktop so a long headline doesn't orphan a
 * word. Both columns are vertically centered via `items-center` so the
 * hero reads as a pair.
 */
function Hero() {
  return (
    <section className="relative overflow-hidden">
      {/* Decorative glow. Tinted from `primary` at low opacity so it tracks
          the brand colour automatically — no hardcoded purple anywhere. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -top-32 left-1/2 h-[32rem] w-[32rem] -translate-x-1/2 rounded-full bg-primary/15 blur-3xl" />
        <div className="absolute -right-24 top-24 h-72 w-72 rounded-full bg-primary/10 blur-3xl" />
      </div>

      <div className="mx-auto max-w-6xl px-6 pt-14 pb-16 md:pt-20 md:pb-24">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-14">
          {/* Text column — left on desktop, top on mobile. */}
          <div className="text-center lg:text-left">
            <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
              </span>
              Now in beta · Pune
            </span>

            {/* Type scale: mobile stays near baseline (text-4xl = 36px) so the
                headline doesn't dominate the 375px viewport and push the CTAs
                below the fold — Phase 1 tested at text-5xl on mobile and the
                headline consumed nearly the full fold. Desktop gets the
                Linear-tier bump (text-6xl → text-7xl, 60 → 72px) where there's
                room for it. Baseline was text-4xl/md:text-6xl; this keeps the
                mobile baseline and only lifts large viewports. */}
            <h1 className="mt-6 text-4xl font-extrabold leading-[1.05] tracking-[-0.022em] text-foreground sm:text-5xl md:text-6xl lg:text-7xl">
              Home services at your doorstep in <span className="text-primary">Pune</span>
            </h1>

            <p className="mx-auto mt-6 max-w-xl text-base leading-relaxed text-muted-foreground md:text-lg lg:mx-0">
              Book verified professionals for cleaning, plumbing, electrical, and salon services.
              Transparent pricing, doorstep OTP verification, no surprises.
            </p>

            <div className="mt-8 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center lg:justify-start">
              <a
                href={DOWNLOAD_URL}
                onClick={() => trackEvent("download_cta_click", { source: "hero" })}
                className="focus-inset group inline-flex items-center justify-center rounded-xl bg-primary px-7 py-3.5 text-base font-semibold text-primary-foreground shadow-lg shadow-primary/20 transition-all hover:shadow-xl hover:shadow-primary/30 hover:brightness-110"
              >
                Download for Android
                <ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </a>
              <a
                href="#how-it-works"
                className="inline-flex items-center justify-center rounded-xl border border-border bg-card px-7 py-3.5 text-base font-semibold text-foreground shadow-sm transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                How it works
              </a>
            </div>

            <p className="mt-4 text-xs text-muted-foreground">
              Currently in beta. Serving select localities in Pune.
            </p>
          </div>

          {/* Visual anchor — stylized booking-card preview. Desktop-only:
              on mobile the hero stays text-first (headline + CTAs own the
              fold), and the preview would otherwise sit below the CTAs where
              it's not visible before scroll anyway. Services carousel below
              is the first visual once the visitor scrolls on mobile. */}
          <div className="hidden lg:block">
            <HeroAnchor />
          </div>
        </div>

        {/* Trust strip — tightened from three large chips to a single inline
            row. Gives the three reassurances without competing with the
            visual anchor above. */}
        <ul className="mx-auto mt-14 flex max-w-3xl flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-muted-foreground sm:text-sm">
          {[
            "KYC-verified professionals",
            "Upfront, fixed pricing",
            "OTP-secured doorstep entry",
          ].map((item, i) => (
            <li key={item} className="flex items-center gap-2">
              {i > 0 && (
                <span aria-hidden className="hidden h-1 w-1 rounded-full bg-border sm:block" />
              )}
              <BadgeCheck className="h-4 w-4 shrink-0 text-primary" />
              {item}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/**
 * Stylized booking-card preview that sits in the hero's right column.
 *
 * Decorative, not interactive — it is a *picture* of the app's booking
 * surface, not a working form. aria-hidden so screen readers skip it (the
 * hero text to its left is the semantic payload).
 *
 * The two offset halo cards behind it (one tinted primary/5, one card/60)
 * give the main card depth without a heavy drop shadow that would compete
 * with the primary CTA's shadow. The `rotate-[0.5deg]` on the main card
 * reads as "preview, not form" — a straight-up card at centre would
 * misread as a login a visitor might try to type into.
 *
 * Deliberately uses the SAME aesthetic as the real app's ServiceSheet +
 * PricingBreakdown surfaces (SVC-384, SVC-392): sm/md rounded corners,
 * outlined ring icons, OKLCH tint stack. When the app's design shifts
 * this card should move with it so the hero never drifts from what the
 * product actually looks like.
 */
function HeroAnchor() {
  return (
    <div aria-hidden className="relative mx-auto max-w-sm lg:mx-0 lg:ml-auto">
      {/* Offset halo cards — depth without a heavy drop shadow. */}
      <div className="absolute -right-4 -top-4 h-full w-full -rotate-3 rounded-2xl border border-primary/20 bg-primary/5" />
      <div className="absolute -bottom-4 -left-4 h-full w-full rotate-2 rounded-2xl border border-border/60 bg-card/60" />

      <div className="relative rotate-[0.5deg] overflow-hidden rounded-2xl border border-border bg-card p-5 shadow-[0_18px_40px_-10px_rgba(25,87,210,0.25)]">
        {/* Service row */}
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <SprayCan className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-foreground">Home Deep Cleaning</p>
            <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
              <CalendarCheck className="h-3 w-3 shrink-0" />
              Tomorrow, 10:00 AM
            </p>
          </div>
          <span className="shrink-0 text-base font-bold tabular-nums text-foreground">₹499</span>
        </div>

        {/* Pro row */}
        <div className="mt-4 flex items-center gap-3 rounded-xl bg-muted/50 px-3 py-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-background text-[11px] font-bold text-primary">
            PR
          </span>
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 truncate text-xs font-medium text-foreground">
              Priya R.
              <BadgeCheck className="h-3 w-3 shrink-0 text-primary" />
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Verified · 2.1 km away · 4.9 ★
            </p>
          </div>
        </div>

        {/* Bill rail — compact version of what PricingBreakdown renders */}
        <div className="mt-4 space-y-1.5 text-xs text-muted-foreground">
          <div className="flex items-center justify-between">
            <span>Service subtotal</span>
            <span className="tabular-nums">₹499</span>
          </div>
          <div className="flex items-center justify-between">
            <span>GST (incl.)</span>
            <span className="tabular-nums">₹76</span>
          </div>
          <div className="h-px bg-border" />
          <div className="flex items-center justify-between pt-1 text-sm font-semibold text-foreground">
            <span>Total</span>
            <span className="tabular-nums">₹499</span>
          </div>
        </div>

        {/* CTA */}
        <div className="mt-4 flex items-center justify-between gap-2 rounded-xl bg-primary px-4 py-3 text-primary-foreground">
          <span className="flex items-center gap-2 text-sm font-semibold">
            <KeyRound className="h-4 w-4" />
            Book · OTP on arrival
          </span>
          <ArrowRight className="h-4 w-4" />
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Services
// ---------------------------------------------------------------------------

/** Desktop: pixels per second the track glides. */
const DRIFT_PX_PER_SEC = 40;
/** Mobile: how long a card rests before it snaps to the next. */
const MOBILE_STEP_MS = 4000;
/** Matches gap-[18px] on the track. Card width is measured, not assumed. */
const CARD_GAP = 18;

/**
 * Services carousel.
 *
 * A SCROLL TRACK, NOT A SLIDESHOW. Every card is in the DOM on first paint
 * and the carousel is horizontal overflow. Do not "optimise" this into
 * rendering only the visible slide: these sixteen names are the richest text
 * content on the page, and mounting one at a time would hide fifteen service
 * names from Google to save nothing.
 *
 * TWO MOTION MODES, BECAUSE THEY CANNOT BE ONE
 *   desktop  a continuous glide, no snapping, arrows to nudge it
 *   mobile   one card per screen, hard snap, stepping every few seconds
 *
 * That split is forced, not a preference. Scroll-snap re-snaps to the nearest
 * card on every frame, so it turns a per-frame glide into a stutter — a
 * carousel cannot both snap and drift. Phones need the snap (a swipe must
 * land on exactly one card) and desktop has the width to make a glide read
 * well, so each breakpoint takes the mode that suits its input.
 *
 * WHY THE LIST IS DUPLICATED IN FULL
 * Both modes loop by subtracting one list-width from scrollLeft. That is only
 * invisible if the pixels at the loop point are identical to the pixels at
 * the start, which needs a whole second copy — a partial set of clones runs
 * out on a wide viewport and the seam shows. The copy is aria-hidden, so the
 * sixteen real names are announced once each and no duplicate <h3> is offered
 * to a crawler.
 */
function ServicesGrid() {
  const trackRef = useRef<HTMLDivElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const [playing, setPlaying] = useState(true);
  const [paused, setPaused] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [isDesktop, setIsDesktop] = useState(true);
  const [activeDot, setActiveDot] = useState(0);
  // SVC-378 Phase 2 TBT recovery: the rAF drift loop previously ran as long
  // as the tab was visible, even with the section far below the fold. On
  // the Phase 1 baseline that contributed to the desktop 820ms TBT.
  // IntersectionObserver gates the loop so it only ticks when the services
  // section is actually in viewport — zero work before scroll, zero after
  // the visitor moves past.
  const [onScreen, setOnScreen] = useState(false);

  // Mirrors activeDot without causing a render. The scroll handler runs on
  // every frame while drifting; calling setState each time would re-render
  // the section sixty times a second for a dot that changes every eight.
  const dotRef = useRef(0);
  // Set while a programmatic smooth scroll is in flight, so the scroll
  // handler does not rebase the track mid-animation and cancel it.
  const animatingRef = useRef(false);

  const REAL_COUNT = SERVICES.length;
  const loopServices = [...SERVICES, ...SERVICES];

  // A visitor who has asked the OS for less motion should never have to press
  // anything. Watched live, so toggling the setting takes effect immediately.
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => setReduceMotion(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  // 640px is Tailwind's `sm`, so the JS motion mode and the CSS layout flip
  // at the same width. Watched rather than read once, or rotating a phone
  // would leave the wrong mode running.
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 640px)");
    const apply = () => setIsDesktop(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  // SVC-378 Phase 2: observe the section itself, not the track, so a long
  // card that just barely intersects doesn't wake the loop. `threshold: 0`
  // + rootMargin gives us "any part of the section visible" which is the
  // right mental model for motion — if a visitor can see the section, it
  // can move; if they can't, it shouldn't.
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setOnScreen(true); // fail open — older browsers get the old behaviour
      return;
    }
    const io = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting), {
      threshold: 0,
      rootMargin: "128px 0px 128px 0px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Measured, not assumed: the card is a fixed 320px on desktop but fills the
  // track on mobile, so a hardcoded width would break the loop on phones.
  const stepWidth = () => {
    const el = trackRef.current;
    if (!el) return 0;
    const card = el.firstElementChild as HTMLElement | null;
    return card ? card.getBoundingClientRect().width + CARD_GAP : el.clientWidth;
  };
  const loopWidth = () => REAL_COUNT * stepWidth();

  // Keeps the dots honest for drift, stepping, arrows and manual swiping
  // alike, since all four ultimately just move scrollLeft.
  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;

    const onScroll = () => {
      const step = stepWidth();
      if (!step) return;

      // Manual swiping can carry past the loop point; rebase it back. Skipped
      // while a smooth scroll is running, because assigning scrollLeft
      // mid-animation cancels the animation.
      if (!animatingRef.current && el.scrollLeft >= loopWidth()) el.scrollLeft -= loopWidth();

      const next = Math.round(el.scrollLeft / step) % REAL_COUNT;
      if (next !== dotRef.current) {
        dotRef.current = next;
        setActiveDot(next);
      }
    };

    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Desktop: continuous glide. requestAnimationFrame rather than setInterval
  // so movement is tied to the display's refresh and stops with the tab.
  // Distance comes from elapsed time, not a fixed step per frame, so it runs
  // at the same speed on a 60Hz and a 120Hz screen.
  //
  // SVC-378 Phase 2: gated on `onScreen` — the loop sleeps when the section
  // isn't visible, recovering the Phase 1 baseline's desktop 820ms TBT.
  useEffect(() => {
    if (!playing || paused || reduceMotion || !isDesktop || !onScreen) return;
    const el = trackRef.current;
    if (!el) return;

    let frame = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;

      const width = loopWidth();
      let next = el.scrollLeft + DRIFT_PX_PER_SEC * dt;
      if (width && next >= width) next -= width;
      el.scrollLeft = next;

      frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, paused, reduceMotion, isDesktop, onScreen]);

  // Mobile: one card at a time, snapping. The rebase happens BEFORE the step
  // rather than after, so scrollLeft never crosses the loop point during the
  // smooth scroll — crossing it mid-animation is what would make the wrap
  // visible as a rewind.
  //
  // Also gated on `onScreen` (Phase 2) — no reason to tick the interval when
  // the visitor can't see the cards moving.
  useEffect(() => {
    if (!playing || paused || reduceMotion || isDesktop || !onScreen) return;
    const el = trackRef.current;
    if (!el) return;

    const id = window.setInterval(() => {
      const step = stepWidth();
      const width = loopWidth();
      if (!step || !width) return;

      if (el.scrollLeft + step >= width) {
        animatingRef.current = false;
        el.scrollTo({ left: el.scrollLeft - width, behavior: "instant" });
      }

      animatingRef.current = true;
      el.scrollBy({ left: step, behavior: "smooth" });
      window.setTimeout(() => {
        animatingRef.current = false;
      }, 600);
    }, MOBILE_STEP_MS);

    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, paused, reduceMotion, isDesktop]);

  // Once the visitor scrolls, swipes or uses a key, the motion is over until
  // they reload. Keyed off intent events rather than the `scroll` event,
  // because the carousel's own scrolling fires that too and would switch
  // itself off immediately.
  const surrender = () => setPlaying(false);

  const nudge = (dir: 1 | -1) => {
    const el = trackRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * stepWidth(), behavior: reduceMotion ? "auto" : "smooth" });
  };

  return (
    <section
      ref={sectionRef}
      id="services"
      className="scroll-mt-20 border-t border-border/60 py-20 md:py-24"
    >
      <div className="mx-auto max-w-6xl px-6">
        <Reveal>
          <SectionHeading
            eyebrow={`What we do · ${SERVICES.length} services`}
            title="Everything your home needs, in one app"
            subtitle="Every job is handled by a professional who has cleared KYC verification — not an anonymous marketplace listing."
          />
        </Reveal>

        <Reveal delay={100} className="mt-12">
          {/* Handlers sit here rather than on Reveal, which takes only
              children/delay/className. Hover and focus SUSPEND the motion
              without cancelling it, so a card cannot slide out from under a
              pointer reaching for it or a keyboard user reading it. */}
          <div
            className="flex items-center gap-0 sm:gap-3"
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
            onFocusCapture={() => setPaused(true)}
            onBlurCapture={() => setPaused(false)}
          >
            {/* Arrows are desktop-only. On a phone they consumed 104px of a
                312px row — which is what clipped the cards — and a thumb
                swipes anyway. */}
            <button
              type="button"
              onClick={() => {
                surrender();
                nudge(-1);
                trackEvent("carousel_interact", { action: "prev" });
              }}
              aria-label="Previous services"
              className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-sm transition-colors hover:border-primary/40 hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:inline-flex"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>

            <div
              ref={trackRef}
              // A scrollable region has to be focusable or a keyboard user
              // cannot reach the cards past the fold, and it needs a name so
              // it is not announced as an anonymous scroll area.
              role="region"
              aria-label="Our services"
              tabIndex={0}
              onWheel={surrender}
              onPointerDown={surrender}
              onKeyDown={surrender}
              // Snap on mobile so a swipe lands on exactly one card; none on
              // desktop, where it would fight the glide.
              className="scrollbar-none flex flex-1 snap-x snap-mandatory gap-[18px] overflow-x-auto p-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:snap-none"
            >
              {loopServices.map((service, i) => (
                <ServiceCard
                  key={`${service.name}-${i}`}
                  service={service}
                  // The second copy is decorative: hidden from assistive tech
                  // so each of the sixteen real names is announced once.
                  // Decorative copies also skip the link wrapper so a
                  // keyboard user never tabs through two of each page.
                  decorative={i >= REAL_COUNT}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                surrender();
                nudge(1);
                trackEvent("carousel_interact", { action: "next" });
              }}
              aria-label="More services"
              className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-sm transition-colors hover:border-primary/40 hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:inline-flex"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>

          {/* Position readout only — the track and arrows are the controls, so
              these are not buttons. aria-hidden because sixteen unlabelled
              dots announce as sixteen pieces of nothing.

              Two renderings: a five-dot window on mobile, because one card
              fills the screen and sixteen 6px dots under it are unreadable
              noise; the full sixteen on desktop, where several cards are
              visible and the row maps to what you can see. */}
          <div aria-hidden className="mt-[18px] flex items-center justify-center gap-1.5 sm:hidden">
            {[-2, -1, 0, 1, 2].map((offset) => {
              const size = offset === 0 ? 8 : Math.abs(offset) === 1 ? 6 : 4;
              return (
                <span
                  key={offset}
                  className="rounded-full transition-all duration-200"
                  style={{
                    width: size,
                    height: size,
                    background: offset === 0 ? "var(--primary)" : "var(--border)",
                  }}
                />
              );
            })}
          </div>

          <div aria-hidden className="mt-[18px] hidden items-center justify-center gap-1.5 sm:flex">
            {SERVICES.map((_, i) => (
              <span
                key={i}
                className="rounded-full transition-all duration-200"
                style={{
                  width: i === activeDot ? 8 : 6,
                  height: i === activeDot ? 8 : 6,
                  background: i === activeDot ? "var(--primary)" : "var(--border)",
                }}
              />
            ))}
          </div>
        </Reveal>

        <Reveal delay={200}>
          <p className="mt-6 text-center text-xs text-muted-foreground">
            Availability varies by locality while we're in beta — open the app to see what can be
            booked at your address today.
          </p>
        </Reveal>
      </div>
    </section>
  );
}

/**
 * One service tile.
 *
 * SVC-502: a card with a `slug` wraps the content in `<a href="/services/<slug>">`
 * so a click navigates to the detail page; a card without a slug stays an
 * `<article>` (no page to send them to yet). Visually identical in both
 * modes — same photo, same scrim, same hover transform. Keyboard focus and
 * screen-reader announcement is the only observable difference, which is
 * the correct trade: unlinked cards announce as the article they are, and
 * linked cards announce their destination.
 *
 * `decorative` hides the duplicate carousel copy from assistive tech AND
 * skips the link wrapper. Without the wrapper skip, a keyboard user would
 * tab through each service twice.
 */
function ServiceCard({ service, decorative }: { service: Service; decorative: boolean }) {
  const { name, photo, slug } = service;

  // Deterministic class string; sharing one so the linked and unlinked
  // cards paint the same hover state.
  const outerClass =
    "group relative block h-[270px] w-full shrink-0 snap-start overflow-hidden rounded-[18px] border border-transparent transition-all duration-300 hover:-translate-y-1 hover:border-primary/35 hover:shadow-[0_16px_32px_-4px_rgba(0,0,0,0.14)] sm:h-[230px] sm:w-[320px] sm:snap-align-none";

  const body = (
    <>
      {photo ? (
        <img
          src={photo}
          // Decorative: the service name is real text laid over
          // the same card, so describing the photo as well would
          // make a screen reader announce each service twice.
          alt=""
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover"
        />
      ) : (
        // Kept for any service added before its artwork arrives;
        // all sixteen have a photo today.
        <div className="h-full w-full bg-[repeating-linear-gradient(135deg,theme(colors.muted),theme(colors.muted)_6px,theme(colors.border)_6px,theme(colors.border)_12px)]" />
      )}

      {/* Scrim, not a flat tint: the photographs run from a bright
          kitchen to a dusk exterior, and only a gradient keeps
          white text legible across all of them. */}
      <div
        aria-hidden
        className="absolute inset-0"
        style={{
          backgroundImage:
            "linear-gradient(0deg, rgba(0,0,0,0.8) 0%, rgba(0,0,0,0.4) 45%, transparent 70%)",
        }}
      />

      <h3 className="absolute inset-x-[18px] bottom-[18px] m-0 text-[19px] font-bold leading-tight text-white sm:inset-x-4 sm:bottom-3.5 sm:text-[15px] sm:font-semibold">
        {name}
      </h3>
    </>
  );

  // Decorative copies are the second half of the carousel loop — hidden
  // from assistive tech and never a link, to avoid tabbing through each
  // service twice. Rendered as an <article>, not an <a>.
  if (decorative) {
    return (
      <article aria-hidden className={outerClass}>
        {body}
      </article>
    );
  }

  // Real card. Six of the sixteen (SVC-502) point at a published detail
  // page; the other ten fall back to the `#services` in-section anchor so
  // the card still responds to a click, just by re-centering the grid
  // rather than navigating away. When the remaining ten get pages, add a
  // `slug` to their SERVICES entry and they graduate to the first branch.
  const href = slug ? `/services/${slug}` : "#services";
  const aria = slug ? name : `${name} (page coming soon)`;
  return (
    <a
      href={href}
      onClick={() =>
        trackEvent("services_grid_card_click", { slug: slug ?? null, has_page: Boolean(slug) })
      }
      aria-label={aria}
      className={outerClass}
    >
      {body}
    </a>
  );
}

// ---------------------------------------------------------------------------
// How it works
// ---------------------------------------------------------------------------

function HowItWorks() {
  return (
    <section
      id="how-it-works"
      className="scroll-mt-20 border-t border-border/60 bg-muted/30 py-20 md:py-24"
    >
      <div className="mx-auto max-w-6xl px-6">
        {/* Asymmetric on purpose, and the only section that is. Every other
            block runs eyebrow -> centred heading -> card grid, so by the
            third repetition the page reads as one long template. Here the
            heading moves left and stays put while the steps run down the
            right as a timeline: same content, different rhythm.

            Not SectionHeading, because that component is centred by
            definition — this heading is left-aligned and column-bound. */}
        <div className="grid grid-cols-1 gap-14 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
          <Reveal>
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">
              How it works
            </p>
            <h2 className="mt-3 text-2xl font-extrabold tracking-[-0.02em] text-foreground md:text-4xl">
              Booked in three steps
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-muted-foreground md:text-base">
              From opening the app to the professional starting work — no phone calls, no haggling.
            </p>
          </Reveal>

          {/* Reveal renders a div, so it wraps the <ol> rather than replacing
              it — a div between a list and its <li> children is invalid HTML
              and strips the list semantics a screen reader announces.

              SVC-378 Phase 2: the rail went from 1px bg-border (near-invisible
              on high-DPI at full brightness, per audit) to 2px bg-primary/20
              — still calm, but visible. Each step gained an inline icon
              beside its title so the step reads as a labelled chapter
              rather than just a header. Per-step stagger was considered and
              dropped: adding it required either Reveal gaining an `as` prop
              (breaks other callsites) or wrapping each <li> in a <div>
              (strips list semantics, which is exactly what the comment
              above warns against). The three steps revealing together is
              the correct trade. */}
          <Reveal delay={100} className="relative pl-2">
            <div
              aria-hidden
              className="absolute bottom-3 left-[23px] top-3 w-[2px] bg-primary/20"
            />
            <ol className="space-y-9">
              {STEPS.map(({ Icon, title, desc }, i) => (
                <li key={title} className="relative flex gap-5">
                  <span className="relative z-10 flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-full border-2 border-primary bg-background text-base font-bold text-primary">
                    {i + 1}
                  </span>
                  <div className="pt-1.5">
                    <div className="flex items-center gap-2">
                      <Icon className="h-4 w-4 text-primary" aria-hidden />
                      <h3 className="text-base font-semibold text-foreground">{title}</h3>
                    </div>
                    <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
                      {desc}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Brand band
// ---------------------------------------------------------------------------

/**
 * Full-bleed brand banner, sitting between two contained sections as a
 * visual break.
 *
 * Art-directed rather than responsive-scaled. The source banner is 2.4:1;
 * squeezed onto a phone at that ratio its baked-in text becomes unreadable,
 * so <picture> serves a narrower crop below 768px that drops the photo
 * collage and keeps the wordmark, tagline, service icons and trust bar. Two
 * files, not one image scaled — a single asset cannot do both jobs.
 *
 * Deliberately not a background-image with live text on top: the artwork
 * already carries its own headline, and stacking ours over it would put two
 * competing messages in one viewport.
 *
 * Not wrapped in a link either. It is a decorative reinforcement, and a
 * large image link whose label is baked-in pixels is poor for screen
 * readers and for anyone navigating by link text.
 */
function BrandBand() {
  return (
    <section aria-label="EazyServ brand banner" className="border-t border-border/60">
      <picture>
        {/* width/height belong on the <source> as well as the <img>. The two
            crops have different aspect ratios (2.40:1 vs 1.46:1), so without
            them the browser reserves the <img>'s ratio at every width and the
            sections below jump when the desktop file loads. */}
        <source media="(min-width: 768px)" srcSet="/brand-banner.jpg" width={1600} height={666} />
        <img
          src="/brand-banner-sm.jpg"
          // The alt stays short on purpose. Everything written into the
          // artwork — the service names, the trust claims — already exists as
          // real text elsewhere on this page, so transcribing it here would
          // just make a screen reader repeat the whole page.
          alt="EazyServ — quick, reliable, hassle-free home services."
          // Must match brand-banner-sm.jpg, not the desktop file.
          width={900}
          height={580}
          // Below the fold, so lazy. Explicit dimensions reserve the space
          // and stop the sections beneath it jumping when it arrives.
          loading="lazy"
          decoding="async"
          className="h-auto w-full"
        />
      </picture>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Trust
// ---------------------------------------------------------------------------

/**
 * TrustBar (SVC-378 Phase 2 rewrite).
 *
 * The audit flagged the previous 6-item 3×2 row as weak feature: mixed icon
 * metaphors, two filler claims, outlined ring treatment that repeated About's
 * icon chip. Phase 2 cuts to the three strongest reasons (see TRUST[]
 * comment above) and gives each a fuller card so the row reads as three
 * commitments, not six soft claims.
 *
 * Card treatment is deliberately heavier than everything else on the page
 * besides the hero: a large filled icon tile at the top, title in semibold,
 * body copy in muted. The staggered Reveal (0 / 80 / 160 ms) animates the
 * three cards in as a sequence, matching the HowItWorks rhythm this section
 * now visually echoes.
 */
function TrustBar() {
  return (
    <section id="why-us" className="scroll-mt-20 border-t border-border/60 py-20 md:py-24">
      <div className="mx-auto max-w-6xl px-6">
        <Reveal>
          <SectionHeading
            eyebrow="Why EazyServ"
            title="Built so you never have to wonder"
            subtitle="The three things that go wrong with home services — and what we do about each."
          />
        </Reveal>

        <div className="mt-14 grid grid-cols-1 gap-5 md:grid-cols-3 md:gap-6">
          {TRUST.map(({ Icon, title, desc }, i) => (
            <Reveal
              key={title}
              delay={80 * i}
              className="group relative overflow-hidden rounded-2xl border border-border bg-card p-7 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-[0_18px_40px_-12px_color-mix(in_oklab,var(--primary)_22%,transparent)]"
            >
              {/* Decorative corner glow — only shows on hover/focus, keeps the
                  rest state calm. Tracks --primary so it reads blue in both
                  themes, no hardcoded colour. */}
              <div
                aria-hidden
                className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-primary/10 opacity-0 blur-2xl transition-opacity duration-300 group-hover:opacity-100"
              />
              <div className="relative">
                <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Icon className="h-6 w-6" />
                </span>
                <p className="mt-5 text-lg font-semibold text-foreground">{title}</p>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{desc}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// About
// ---------------------------------------------------------------------------

function About() {
  return (
    <section id="about" className="scroll-mt-20 border-t border-border/60 py-20 md:py-24">
      <div className="mx-auto max-w-6xl px-6">
        <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-2 lg:gap-16">
          <Reveal>
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">
              Who we are
            </p>
            <h2 className="mt-3 text-2xl font-extrabold tracking-[-0.02em] text-foreground md:text-4xl">
              Built in Pune, for Pune
            </h2>

            {/* Merged from the company profile's "About Us" and the wording
                that was already here. Two edits to the profile text were
                deliberate:

                - It says professionals are "verified, trained and reliable".
                  KYC verification is shipped; training and certification
                  appear only as a future step in the profile's partner
                  journey. Claiming "trained" today would outrun the product.
                - terms.md §(b) states Service Professionals are independent
                  third parties and NOT employees, agents or contractors.
                  "Our plumbers" or "our staff" would contradict our own
                  terms, so this stays "independent professionals". */}
            <p className="mt-6 text-sm leading-relaxed text-muted-foreground md:text-base">
              EazyServ is a technology-driven home services marketplace headquartered in Pune,
              Maharashtra. We connect you with independent professionals — cleaners, plumbers,
              electricians, carpenters and beauticians — who work for themselves and have cleared
              our verification before taking a single booking.
            </p>
            <p className="mt-4 text-sm leading-relaxed text-muted-foreground md:text-base">
              Our goal is to simplify everyday living with fast, affordable, high-quality services —
              while creating sustainable earning opportunities for skilled professionals in the
              city.
            </p>
            <p className="mt-4 text-sm leading-relaxed text-muted-foreground md:text-base">
              Booking someone to come into your home usually means phone calls, unclear prices and
              hoping the right person shows up. We built EazyServ so you see the price before you
              commit, know the professional has been checked, and stay in control right up to the
              moment work begins.
            </p>

            <a
              href="#how-it-works"
              className="mt-7 inline-flex items-center text-sm font-semibold text-primary transition-colors hover:brightness-110"
            >
              See how a booking works
              <ArrowRight className="ml-1.5 h-4 w-4" />
            </a>
          </Reveal>

          {/* The Reveal wraps the <ul> rather than replacing it — a <div>
              between <ul> and its <li> children is invalid HTML and drops the
              list semantics screen readers rely on. */}
          <Reveal delay={120}>
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {ABOUT_FACTS.map(({ Icon, title, desc }) => (
                <li
                  key={title}
                  className="rounded-2xl border border-border bg-card p-5 shadow-sm transition-shadow hover:shadow-md"
                >
                  {/* Only the radius differs from the shared tile — a
                      tighter corner to set the facts apart from Steps. */}
                  <div className="mb-3 inline-flex rounded-md bg-primary/10 p-2.5 text-primary">
                    <Icon className="h-4 w-4" />
                  </div>
                  <p className="text-sm font-semibold leading-snug text-foreground">{title}</p>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{desc}</p>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>

        <Reveal delay={80} className="mt-14 grid grid-cols-1 gap-6 md:mt-16 md:grid-cols-2">
          {/* Vision sits in a tinted panel and mission in a plain one, so the
              two read as a pair without either needing a new colour. */}
          <div className="rounded-2xl border border-primary/20 bg-primary/5 p-7">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">
              Our vision
            </p>
            <p className="mt-3 text-base leading-relaxed text-foreground md:text-lg">{VISION}</p>
          </div>

          <div className="rounded-2xl border border-border bg-card p-7 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">
              Our mission
            </p>
            <ul className="mt-4 space-y-3">
              {MISSION.map(({ Icon, text }) => (
                <li key={text} className="flex items-start gap-3">
                  <span className="mt-0.5 shrink-0 rounded-lg bg-primary/10 p-1.5 text-primary">
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <span className="text-sm leading-relaxed text-muted-foreground">{text}</span>
                </li>
              ))}
            </ul>
          </div>
        </Reveal>

        {/* SVC-378 Phase 3: CORE_VALUES row cut.
            The audit flagged this as filler: "Trust / Transparency / Quality /
            Innovation / Customer First / Professional Excellence" — six
            near-universal words carrying no customer-decisive weight. The
            source comment at CORE_VALUES itself already agreed they were
            "near-universal". Cut recovers ~90px of vertical space without
            losing any claim a visitor acts on. The constant is kept for
            posterity (and so a future copy pass can put the row back under
            a stronger framing if desired — e.g. values tied to measurable
            commitments). */}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// FAQ — native <details> so it works without JS and adds no dependency.
// ---------------------------------------------------------------------------

function Faq() {
  return (
    <section id="faq" className="scroll-mt-20 border-t border-border/60 bg-muted/30 py-20 md:py-24">
      <div className="mx-auto max-w-3xl px-6">
        <Reveal>
          <SectionHeading eyebrow="FAQ" title="Questions people ask first" />
        </Reveal>

        <Reveal delay={100} className="mt-10 space-y-3">
          {FAQS.map(({ q, a }) => (
            <details
              key={q}
              onToggle={(e) => {
                // onToggle fires on both open AND close; only the opens are a funnel
                // signal, so this guard halves the event volume and keeps the data
                // readable as "how many people cared enough to expand this one."
                if ((e.currentTarget as HTMLDetailsElement).open) {
                  trackEvent("faq_expand", { q: q.slice(0, 80) });
                }
              }}
              className="group rounded-xl border border-border bg-card px-5 py-4 shadow-sm transition-colors [&[open]]:border-primary/30"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-foreground marker:hidden">
                {q}
                <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180" />
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{a}</p>
            </details>
          ))}
        </Reveal>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Closing CTA
// ---------------------------------------------------------------------------

/**
 * CallToAction (SVC-378 Phase 3 rewrite).
 *
 * Audit flagged previous as a repeat of the hero: same copy shape ("Ready
 * when you are" / "Download the app...") and the same single primary CTA
 * the hero already made louder. A reader who's scrolled this far needs a
 * *different* moment — concrete next step framed around their own
 * urgency, plus a soft fallback for the fence-sitter who isn't ready to
 * install.
 *
 * Heading rewrites to a question that places the reader in the flow
 * ("Something to book today?"). Secondary CTA goes to the FAQ (nearer
 * than Download, for the "I have one more question" visitor) rather than
 * a mailto, which would route past the FAQ to support@ unnecessarily.
 */
function CallToAction() {
  return (
    <section className="border-t border-border/60 py-20 md:py-24">
      <div className="mx-auto max-w-6xl px-6">
        {/* shadow-primary-lift is deliberately rare — this and the Android
            download card are the only two blocks carrying it. Its whole job
            is to stand out from the flat shadow-sm cards in Services, Trust,
            About and Steps, which is exactly what spreading it would cost. */}
        <Reveal className="shadow-primary-lift relative overflow-hidden rounded-3xl border border-primary/20 bg-primary/5 px-6 py-14 text-center md:px-16 md:py-16">
          <div
            aria-hidden
            className="pointer-events-none absolute -top-24 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-primary/15 blur-3xl"
          />
          <h2 className="text-2xl font-extrabold tracking-[-0.02em] text-foreground md:text-3xl">
            Something to book today?
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground md:text-base">
            Install EazyServ, pick a service, and a verified professional is at your doorstep. In
            that order. In a couple of minutes.
          </p>
          <div className="mt-8 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
            <a
              href={DOWNLOAD_URL}
              onClick={() => trackEvent("download_cta_click", { source: "closer" })}
              className="focus-inset group inline-flex items-center justify-center rounded-xl bg-primary px-7 py-3.5 text-base font-semibold text-primary-foreground shadow-lg shadow-primary/20 transition-all hover:shadow-xl hover:shadow-primary/30 hover:brightness-110"
            >
              Download for Android
              <ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </a>
            <a
              href="#faq"
              className="inline-flex items-center justify-center rounded-xl border border-border bg-card px-7 py-3.5 text-base font-semibold text-foreground shadow-sm transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              First, a question
            </a>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Footer
// ---------------------------------------------------------------------------

function Footer() {
  return (
    // `footer-navy` is defined in marketing-theme.css and carries the whole
    // dark treatment: the navy background plus re-pointed --foreground,
    // --muted-foreground, --primary, --ring, --card and --border for
    // everything inside. No colour is named here on purpose — the utilities
    // below are unchanged and simply resolve against the new tokens.
    <footer className="footer-navy">
      <div className="mx-auto max-w-6xl px-6 py-14">
        <div className="grid grid-cols-2 gap-8 md:grid-cols-4">
          <div className="col-span-2 md:col-span-1">
            <div className="flex items-center gap-2">
              <BrandMark />
              <span className="text-lg font-extrabold tracking-tight text-foreground">
                EazyServ
              </span>
            </div>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-muted-foreground">
              On-demand home services in Pune, from professionals who have cleared verification.
            </p>
            <SocialRow />
          </div>

          {/* SVC-378 Phase 3: service names are now plain text labels (not
              links), with "All services" the single navigable item in the
              column. Six identical #services anchors in a row made a screen
              reader announce six indistinguishable destinations — the audit's
              a11y jank point. Labels still signal breadth; the single link
              carries anyone who wants the full view.

              Sliced rather than hand-listed so reordering SERVICES reorders
              the footer with it, and nothing can drift out of sync. */}
          <FooterServicesColumn names={SERVICES.slice(0, 6).map((s) => s.name)} />
          <FooterColumn
            title="Company"
            links={[
              ["About us", "#about"],
              ["How it works", "#how-it-works"],
              ["Why EazyServ", "#why-us"],
              ["FAQ", "#faq"],
              ["Blog", "/blog"],
              ["Download", DOWNLOAD_URL],
            ]}
          />
          <FooterColumn
            title="Legal"
            links={[
              ["Status", "/status"],
              ["Privacy", PRIVACY_URL],
              ["Terms", TERMS_URL],
              ["Refund", REFUND_URL],
              [SUPPORT_EMAIL, `mailto:${SUPPORT_EMAIL}`],
            ]}
          />
        </div>

        <div className="mt-12 border-t border-border/60 pt-6 text-sm text-muted-foreground">
          © {new Date().getFullYear()} EazyServ. All rights reserved.
        </div>
      </div>
    </footer>
  );
}

/**
 * Footer social row. Always renders every entry in SOCIALS.
 *
 * Destination is `href` (our profile) when we have one, otherwise `home`
 * (the platform's own site) so the icon is clickable in the meantime. The
 * tooltip and aria-label say which of the two the visitor is getting, so a
 * screen-reader user isn't told "EazyServ on Instagram" and then landed on
 * Instagram's homepage.
 *
 * `rel="me"` is only set on real profile links — it is a claim that the
 * target represents us, which is false for a platform homepage.
 */
function SocialRow() {
  // SVC-378 Phase 3: filter out entries without a real profile href. The
  // previous "falls back to platform homepage" pattern meant a visitor could
  // click a LinkedIn icon and land on linkedin.com — a dead link in effect.
  // On a Linear-tier page that reads as unpolished. The SOCIALS entry stays
  // in the config (one-line edit to turn it back on once a profile exists).
  const withProfile = SOCIALS.filter((s) => s.href);
  return (
    <div className="mt-6">
      {/* The heading is tied to the list with aria-labelledby so the icons
          are announced as a named group rather than five loose links. */}
      <p id="social-heading" className="text-sm font-semibold text-foreground">
        Find us on
      </p>
      <ul aria-labelledby="social-heading" className="mt-3 flex items-center gap-2">
        {withProfile.map(({ name, href, Icon }) => (
          <li key={name}>
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer me"
              aria-label={`EazyServ on ${name}`}
              title={`EazyServ on ${name}`}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:border-primary/30 hover:bg-primary/10 hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <Icon className="h-4 w-4" />
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

function FooterColumn({
  title,
  links,
}: {
  title: string;
  links: ReadonlyArray<readonly [string, string]>;
}) {
  return (
    <div>
      <p className="text-sm font-semibold text-foreground">{title}</p>
      <ul className="mt-3 space-y-2">
        {links.map(([label, href]) => (
          <li key={label}>
            <a
              href={href}
              className="text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              {label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Services column (SVC-378 Phase 3).
 *
 * Service names render as plain text labels — signalling breadth without
 * giving a screen reader six identical links to the same #services anchor.
 * The one navigable item is "All services", styled as the primary action.
 */
function FooterServicesColumn({ names }: { names: readonly string[] }) {
  return (
    <div>
      <p className="text-sm font-semibold text-foreground">Services</p>
      <ul className="mt-3 space-y-2">
        {names.map((name) => (
          <li key={name} className="text-sm text-muted-foreground">
            {name}
          </li>
        ))}
        <li>
          <a
            href="#services"
            className="text-sm font-semibold text-primary transition-colors hover:brightness-110"
          >
            All services
          </a>
        </li>
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Shared
// ---------------------------------------------------------------------------

/**
 * The gear mark, cropped from the supplied logo lockup and used in the
 * header and footer next to the wordmark.
 *
 * It renders as a rounded tile rather than a free-floating glyph because
 * the source (brand/logo.jpeg) is a JPEG with no alpha channel — the navy
 * backdrop is baked into the pixels. A tile makes that deliberate instead
 * of accidental. If the designer supplies an SVG or a PNG with
 * transparency, swap the file and drop the rounded/tile classes.
 * brand/README.md has the crop command that produced logo-mark.png.
 *
 * alt="" is intentional. Everywhere this appears it sits directly beside
 * the word "EazyServ" as live text, so labelling the image too would make a
 * screen reader announce the brand twice.
 */
function BrandMark() {
  // The source JPEG has a navy background baked in, which disappears into
  // the dark-mode background. A subtle 1px ring + a touch of brand tint
  // around the tile in dark mode gives it the same "present, not a
  // floating glyph" treatment it has on light. CSS-only; no new asset.
  return (
    <img
      src="/logo-mark.png"
      alt=""
      width={32}
      height={32}
      className="h-8 w-8 rounded-lg dark:shadow-[0_0_0_1px_var(--border),0_0_12px_-2px_color-mix(in_oklab,var(--primary)_35%,transparent)]"
    />
  );
}

function SectionHeading({
  eyebrow,
  title,
  subtitle,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
}) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="text-xs font-semibold uppercase tracking-wider text-primary">{eyebrow}</p>
      <h2 className="mt-3 text-2xl font-extrabold tracking-[-0.02em] text-foreground md:text-4xl">
        {title}
      </h2>
      {subtitle && (
        <p className="mt-4 text-sm leading-relaxed text-muted-foreground md:text-base">
          {subtitle}
        </p>
      )}
    </div>
  );
}
