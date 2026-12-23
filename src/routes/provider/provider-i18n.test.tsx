/**
 * The SP's own screens in Hindi and Marathi (SVC-376): the copy is translated,
 * nothing renders as a raw key, digits stay Latin, and what the SP or the
 * customer typed — service names, addresses, team members' names — stays as
 * typed. English is pinned beside each, because with i18n off it must be
 * exactly what the screens said before.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ApiError } from "@/lib/api";

const { toast, profile, services, bookings, teamQuery, offer } = vi.hoisted(() => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
  profile: vi.fn(),
  services: vi.fn(),
  bookings: vi.fn(),
  teamQuery: vi.fn(),
  offer: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (opts: unknown) => opts,
  Link: ({ children, ...props }: React.PropsWithChildren<Record<string, unknown>>) => (
    <a {...props}>{children}</a>
  ),
  useNavigate: () => vi.fn(),
  useRouterState: ({ select }: { select: (s: unknown) => unknown }) =>
    select({ location: { pathname: "/provider" } }),
}));
vi.mock("sonner", () => ({ toast }));
vi.mock("framer-motion", () => ({
  // SVC-538: Home's NeedsAttention folds its nudges with AnimatePresence.
  AnimatePresence: ({ children }: React.PropsWithChildren) => <>{children}</>,
  motion: {
    div: ({ children, ...props }: React.PropsWithChildren<Record<string, unknown>>) => (
      <div {...props}>{children}</div>
    ),
    span: ({ children, ...props }: React.PropsWithChildren<Record<string, unknown>>) => (
      <span {...props}>{children}</span>
    ),
  },
  useReducedMotion: () => false,
}));
vi.mock("@/components/AccountAvatar", () => ({ AccountAvatar: () => null }));
vi.mock("@/components/InstallSheet", () => ({ InstallSheet: () => null }));
vi.mock("@/components/provider/EarningsRow", () => ({ EarningsRow: () => null }));
vi.mock("@/lib/auth-context", () => ({ useAuth: () => ({ user: { name: "Ravi" } }) }));
vi.mock("@/lib/install", () => ({
  useInstallState: () => ({ state: "installed", promptInstall: vi.fn() }),
}));
vi.mock("@/lib/fcm", () => ({
  getPushPermission: () => Promise.resolve("granted"),
  enablePushNotifications: vi.fn(),
}));
// SVC-439: the unseen service-request badge has its own tests
// (AccountAvatar.badge.test.tsx); this file replaces useApi wholesale.
vi.mock("@/hooks/useServiceRequestBadge", () => ({
  useServiceRequestBadge: () => ({ count: 0, label: "" }),
}));
vi.mock("@/hooks/useApi", () => ({
  useBookings: () => bookings(),
  useProviderProfile: () => profile(),
  useProviderServices: () => services(),
  useSetOnlineStatus: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useCancelBooking: () => ({ mutate: vi.fn(), isPending: false }),
  useMarkEnRoute: () => ({ mutate: vi.fn(), isPending: false }),
  useStartBooking: () => ({ mutate: vi.fn(), isPending: false }),
  useCompleteBooking: () => ({ mutate: vi.fn(), isPending: false }),
  // SVC-491: ProviderHomeHero reads lifetime + completed_count. Stub a
  // zero-state response so these i18n assertions can render Home without
  // the hook's real network call.
  useEarningsSummary: () => ({
    data: { lifetime_payout: 0, completed_count: 0 },
    isLoading: false,
    isError: false,
  }),
}));
// SVC-508 item 10: the status card's state. The hook has its own tests
// (useWorkStatus.test.tsx); here it follows the mocked profile.
vi.mock("@/hooks/useWorkStatus", () => ({
  useSpWorkStatus: () => ({
    isOnline: profile().data?.is_online ?? false,
    loaded: true,
    pending: null,
    canGoOnline: profile().data?.kyc_status === "verified",
    canGoOffline: true,
    setOnline: vi.fn(),
  }),
}));
vi.mock("@/hooks/useTeam", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/hooks/useTeam")>()),
  useTeam: () => teamQuery(),
  useAssignPro: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@/hooks/useBookingOffer", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/hooks/useBookingOffer")>()),
  useBookingOffer: () => ({ data: offer(), error: null, isLoading: false }),
  useAcceptOffer: () => ({ mutate: vi.fn(), isPending: false }),
}));

import { Route as HomeRoute } from "@/routes/provider/index";
import { LiveJobs } from "@/components/provider/LiveJobs";
import { IncomingRequestCard } from "@/components/provider/IncomingRequestCard";
import { TeamPicker } from "@/components/provider/TeamPicker";
import { teamErrorMessage } from "@/hooks/useTeam";
import { acceptErrorMessage } from "@/hooks/useBookingOffer";
import { FixedLanguage } from "@/i18n/LanguageProvider";
import { englishT } from "@/i18n";
import i18n from "@/i18n";
import type { AppLanguage } from "@/i18n/languages";
import type { Booking } from "@/lib/mock-data";

const Home = (HomeRoute as unknown as { component: () => React.ReactElement }).component;

/** A rendered i18n key looks like `home.title` / `picker.assignTo`. */
const RAW_KEY = /\b[a-z]+[A-Za-z]*\.[a-z][A-Za-z_]+\b/;
const DEVANAGARI_DIGIT = /[०-९]/;
// SVC-491: "Provider Home" dropped — the pre-Phase-2 h1 is gone. Hero
// greeting replaces it; the regex keeps the surrounding English
// anchors ("You're", "Identity verified", etc.) that would still
// signal a leak.
const LATIN_LETTERS_ONLY_ENGLISH = /You're|Welcome back|Identity verified|No jobs right now/;

function inLang(lang: AppLanguage, ui: React.ReactNode) {
  return render(<FixedLanguage lang={lang}>{ui}</FixedLanguage>);
}

const pageText = () => document.body.textContent ?? "";

/**
 * Home, with its nudges unfolded. This file's SP has no email and an
 * unfinished checklist: two nudges, which SVC-538 folds into one row. These
 * tests read the checklist and its translations, so they open the row first.
 */
function home(lang: AppLanguage) {
  inLang(lang, <Home />);
  const row = screen.queryByTestId("needs-attention-row");
  if (row) fireEvent.click(row);
}

const job = (over: Partial<Booking> = {}) =>
  ({
    id: "b1",
    status: "ACCEPTED",
    service: { name: "Bathroom deep cleaning" },
    address: { id: "a1", full: "12 MG Road, Kharadi", label: "Home", lat: 1, lng: 2 },
    providerPayout: 125000,
    scheduledAt: undefined,
    ...over,
  }) as unknown as Booking;

const OFFER = {
  booking_id: "b1",
  service_name: "Bathroom deep cleaning",
  service_amount: 125000,
  full_address: "Flat 7, Karve Nagar, Pune",
  distance_km: 0.4,
  expires_at: "2026-09-14T18:35:37.541591Z",
  seconds_remaining: 104,
};

const PROS = [
  {
    id: "me",
    display_name: "Ravi",
    profile_photo_url: null,
    is_self: true,
    busy: false,
    accepts_direct_jobs: true,
  },
  {
    id: "p2",
    display_name: "Suresh Patil",
    profile_photo_url: null,
    is_self: false,
    busy: true,
    accepts_direct_jobs: true,
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  profile.mockReturnValue({
    data: { kyc_status: "submitted", is_online: false, profile_photo_url: null },
    isLoading: false,
  });
  services.mockReturnValue({ data: [] });
  bookings.mockReturnValue({ data: [], isLoading: false, isError: false });
  teamQuery.mockReturnValue({ data: undefined });
  offer.mockReturnValue(OFFER);
});

const COPY = {
  hi: {
    // SVC-491: provider Home's headline is now the hero greeting, not
    // "Provider Home" (that text was removed with ProviderHeader).
    homeTitle: "वापसी पर स्वागत है",
    kyc: "पहचान सत्यापित",
    goOnline: "ऑनलाइन हों",
    accepted: "स्वीकार किया",
    away: "0.4 km दूर",
    accept: "स्वीकार करें",
    picker: "यह काम कौन करेगा?",
    assignTo: "Suresh Patil को सौंपें",
    busy: "काम पर है",
  },
  mr: {
    homeTitle: "पुन्हा स्वागत आहे",
    kyc: "ओळख पडताळली",
    goOnline: "ऑनलाइन व्हा",
    accepted: "स्वीकारले",
    away: "0.4 km दूर",
    accept: "स्वीकारा",
    picker: "हे काम कोण करेल?",
    assignTo: "Suresh Patil यांना सोपवा",
    busy: "कामावर आहे",
  },
} as const;

describe.each(["hi", "mr"] as const)("SP screens in %s", (lang) => {
  it("translates Home: header, switch, readiness checklist", () => {
    home(lang);
    expect(screen.getByText(COPY[lang].homeTitle)).toBeInTheDocument();
    // SVC-508 item 10: the status card's shared (common) copy.
    expect(screen.getByRole("button", { name: COPY[lang].goOnline })).toBeInTheDocument();
    expect(screen.getByText(COPY[lang].kyc)).toBeInTheDocument();
    expect(pageText()).not.toMatch(RAW_KEY);
    expect(pageText()).not.toMatch(LATIN_LETTERS_ONLY_ENGLISH);
  });

  it("translates the live job card, keeps the address and Latin digits", () => {
    inLang(lang, <LiveJobs jobs={[job()]} isLoading={false} isError={false} />);
    expect(screen.getByText(COPY[lang].accepted)).toBeInTheDocument();
    expect(screen.getByText("12 MG Road, Kharadi")).toBeInTheDocument();
    expect(screen.getByText("Bathroom deep cleaning")).toBeInTheDocument();
    // Indian grouping, Latin digits, in every language.
    expect(screen.getByText("₹1,25,000")).toBeInTheDocument();
    expect(pageText()).not.toMatch(DEVANAGARI_DIGIT);
    expect(pageText()).not.toMatch(RAW_KEY);
    expect(pageText()).not.toMatch(/View all jobs|Accepted/);
  });

  it("translates the incoming request card, keeps the service and address", () => {
    inLang(lang, <IncomingRequestCard bookingId="b1" onDismiss={vi.fn()} />);
    expect(screen.getByText(COPY[lang].away)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: COPY[lang].accept })).toBeInTheDocument();
    expect(screen.getByText("Flat 7, Karve Nagar, Pune")).toBeInTheDocument();
    expect(screen.getByText("₹1,25,000")).toBeInTheDocument();
    expect(pageText()).not.toMatch(DEVANAGARI_DIGIT);
    expect(pageText()).not.toMatch(/New job nearby|Ignore/);
  });

  it("translates the team picker, keeps the member's name", () => {
    inLang(
      lang,
      <TeamPicker
        bookingId="b1"
        pros={PROS}
        expired={false}
        onBack={vi.fn()}
        onDismiss={vi.fn()}
      />,
    );
    expect(screen.getByText(COPY[lang].picker)).toBeInTheDocument();
    expect(screen.getByText(COPY[lang].busy)).toBeInTheDocument();
    expect(screen.getByText("Suresh Patil")).toBeInTheDocument();
    expect(pageText()).not.toMatch(RAW_KEY);
    expect(pageText()).not.toMatch(/Who's doing|On a job|\(You\)/);
  });

  it("translates every team error code, and keeps an uncoded server message", () => {
    const t = i18n.getFixedT(lang, "provider");
    for (const code of [
      "PRO_BUSY",
      "PRO_OFFLINE",
      "INVITE_ALREADY_PENDING",
      "NO_TEAM_TO_DISPATCH",
    ]) {
      const text = teamErrorMessage(new ApiError(409, "english", undefined, code), t);
      expect(text, code).not.toMatch(RAW_KEY);
      expect(text, code).not.toBe("english");
    }
    expect(teamErrorMessage(new ApiError(400, "Server said so"), t)).toBe("Server said so");
    expect(teamErrorMessage(new TypeError("Failed to fetch"), t)).not.toMatch(/Failed to fetch/);
  });

  it("translates the accept failure, never a raw browser string", () => {
    const t = i18n.getFixedT(lang, "provider");
    expect(acceptErrorMessage(new TypeError("Failed to fetch"), t, lang)).not.toMatch(
      /Failed to fetch|Could not accept/,
    );
  });
});

describe("a rejected SP's KYC row (SVC-444)", () => {
  const rejected = (kyc_rejection_reason: string | null | undefined) =>
    profile.mockReturnValue({
      data: {
        kyc_status: "rejected",
        kyc_rejection_reason,
        is_online: false,
        profile_photo_url: null,
      },
      isLoading: false,
    });

  it("shows the reason beside the rejection line and the resubmit link", () => {
    rejected("Aadhaar photo is blurred");
    home("en");
    expect(
      screen.getByText("Your documents were rejected. Please submit them again."),
    ).toBeInTheDocument();
    expect(screen.getByText("Reason: Aadhaar photo is blurred")).toBeInTheDocument();
    expect(screen.getByText("Resubmit documents")).toBeInTheDocument();
  });

  it.each([
    ["hi", "कारण: Aadhaar photo is blurred"],
    ["mr", "कारण: Aadhaar photo is blurred"],
  ] as const)("%s: translates the label, quotes the reviewer's words", (lang, line) => {
    rejected("Aadhaar photo is blurred");
    home(lang);
    expect(screen.getByText(line)).toBeInTheDocument();
  });

  it("trims the reason and drops one trailing period, as the Pro's does", () => {
    rejected("  Aadhaar photo is blurred.  ");
    home("en");
    expect(screen.getByText("Reason: Aadhaar photo is blurred")).toBeInTheDocument();
  });

  it.each([[null], [undefined], ["   "], ["."]])("falls back to today's text for %j", (reason) => {
    rejected(reason);
    home("en");
    expect(
      screen.getByText("Your documents were rejected. Please submit them again."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/^Reason:/)).not.toBeInTheDocument();
    expect(screen.getByText("Resubmit documents")).toBeInTheDocument();
  });

  it("keeps a long unbroken reason whole, and lets it wrap", () => {
    const reason = "x".repeat(500);
    rejected(reason);
    home("en");
    const line = screen.getByText(`Reason: ${reason}`);
    expect(line).toHaveClass("[overflow-wrap:anywhere]");
    // overflow-wrap can't shrink a flex child unless its box may go below content width.
    expect(line.parentElement).toHaveClass("min-w-0");
  });

  it("shows no reason once the status has moved on", () => {
    profile.mockReturnValue({
      data: {
        kyc_status: "submitted",
        kyc_rejection_reason: "Left over",
        is_online: false,
        profile_photo_url: null,
      },
      isLoading: false,
    });
    home("en");
    expect(screen.queryByText(/Left over/)).not.toBeInTheDocument();
  });
});

describe("SP screens in English", () => {
  // SVC-491: the Home surface changed in Phase 2 — "Provider Home" h1
  // and the shadcn Switch are gone. Hero + status card (SVC-508 item 10) +
  // collapsed checklist replace them. Assertions updated to the new shape; the
  // intent (English copy present, no translation applied) is preserved.
  it("are what they were before translation", () => {
    profile.mockReturnValue({
      // Eligible branch would collapse the checklist; keep it ineligible
      // so the full "subscribed to 2 services" row is on screen.
      data: { kyc_status: "submitted", is_online: false, profile_photo_url: null },
      isLoading: false,
    });
    services.mockReturnValue({ data: ["s1", "s2"] });
    home("en");
    // Hero greeting + name replace the old "Provider Home" h1.
    expect(screen.getByText("Welcome back")).toBeInTheDocument();
    // SVC-508 item 10: the status card's button names the action.
    expect(screen.getByRole("button", { name: "Go online" })).toBeInTheDocument();
    // Readiness checklist still renders fully for an ineligible provider.
    expect(screen.getByText("You're subscribed to 2 services.")).toBeInTheDocument();
  });

  it("keeps the singular service line", () => {
    services.mockReturnValue({ data: ["s1"] });
    profile.mockReturnValue({
      // SVC-491: an eligible provider collapses the checklist to one row,
      // which hides this detail. Pin to submitted so the full list renders.
      data: { kyc_status: "submitted", is_online: false, profile_photo_url: null },
      isLoading: false,
    });
    home("en");
    expect(screen.getByText("You're subscribed to 1 service.")).toBeInTheDocument();
  });

  it("keeps the helpers' English when no t is passed", () => {
    expect(teamErrorMessage(new ApiError(409, "x", undefined, "PRO_BUSY"))).toBe(
      "They're on another job right now. Pick someone else.",
    );
    expect(teamErrorMessage(new ApiError(429, "x"))).toBe(
      "Too many invites in the last hour. Try again later.",
    );
    expect(teamErrorMessage("??")).toBe(
      "Something went wrong. Check your connection and try again.",
    );
    expect(acceptErrorMessage("??")).toBe("Could not accept this job.");
    expect(englishT("provider")("incoming.selfNotTaking")).toBe(
      "You've switched off taking jobs yourself. Switch it back on in My Team to take this one.",
    );
  });
});
