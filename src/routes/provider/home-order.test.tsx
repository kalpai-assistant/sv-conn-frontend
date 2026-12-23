/**
 * SVC-538: SP Home's order and its one "needs attention" block, on the real
 * page. The work status card, live jobs and earnings are stubbed to markers
 * (their insides have their own tests); the nudges, the checklist, the email
 * banner and NeedsAttention are real.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const { profile, services, auth, push, install, sheets } = vi.hoisted(() => ({
  profile: vi.fn(),
  services: vi.fn(),
  auth: { user: { id: "u1", name: "Ravi", email: "ravi@example.com" as string | null } },
  push: { permission: "granted" as string },
  install: { state: "installed" as string },
  sheets: { install: false, email: false },
}));

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (opts: unknown) => opts,
  Link: ({ children, to }: React.PropsWithChildren<{ to: string }>) => <a href={to}>{children}</a>,
}));
vi.mock("framer-motion", async () => {
  const React = await import("react");
  type P = React.HTMLAttributes<HTMLElement> & {
    initial?: unknown;
    animate?: unknown;
    exit?: unknown;
    transition?: unknown;
  };
  return {
    AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
    motion: {
      div: ({ children, initial: _i, animate: _a, exit: _e, transition: _t, ...rest }: P) => (
        <div {...rest}>{children}</div>
      ),
    },
    useReducedMotion: () => false,
  };
});
vi.mock("@/lib/auth-context", () => ({ useAuth: () => auth }));
vi.mock("@/lib/fcm", () => ({
  getPushPermission: () => Promise.resolve(push.permission),
  enablePushNotifications: vi.fn(),
}));
vi.mock("@/lib/install", () => ({
  useInstallState: () => ({ state: install.state, promptInstall: vi.fn() }),
}));
vi.mock("@/hooks/useApi", () => ({
  useBookings: () => ({ data: [], isLoading: false, isError: false }),
  useProviderProfile: () => profile(),
  useProviderServices: () => services(),
}));
vi.mock("@/hooks/useWorkStatus", () => ({
  useSpWorkStatus: () => ({ isOnline: profile().data?.is_online ?? false }),
}));
vi.mock("@/components/provider/ProviderHomeHero", () => ({ ProviderHomeHero: () => null }));
vi.mock("@/components/WorkStatusCard", () => ({
  WorkStatusCard: () => <div data-testid="work-status" />,
}));
vi.mock("@/components/provider/LiveJobs", () => ({
  LiveJobs: () => <div data-testid="live-jobs" />,
}));
vi.mock("@/components/provider/EarningsRow", () => ({
  EarningsRow: () => <div data-testid="earnings" />,
}));
// The sheets record whether they are open, so a test can see that a nudge's
// action still reaches them however the block is folded.
vi.mock("@/components/InstallSheet", () => ({
  InstallSheet: ({ open }: { open: boolean }) => {
    sheets.install = open;
    return null;
  },
}));
vi.mock("@/components/provider/EmailSheet", () => ({
  EmailSheet: ({ open }: { open: boolean }) => {
    sheets.email = open;
    return null;
  },
}));

import { Route } from "@/routes/provider/index";
import { FixedLanguage } from "@/i18n/LanguageProvider";

const Home = (Route as unknown as { component: () => React.ReactElement }).component;

const PUSH = "You won't be alerted about new jobs";
const CHECKLIST = "You won't receive job requests yet";
const EMAIL = "Add your email";

function sp(over: { kyc?: string; online?: boolean; services?: number; reason?: string } = {}) {
  profile.mockReturnValue({
    data: {
      kyc_status: over.kyc ?? "verified",
      kyc_rejection_reason: over.reason ?? null,
      is_online: over.online ?? true,
      profile_photo_url: null,
    },
    isLoading: false,
  });
  services.mockReturnValue({ data: Array.from({ length: over.services ?? 1 }, (_, i) => i) });
}

/** Push fixable: the web/iOS-Safari case, the only one Home offers today. */
function pushOff() {
  push.permission = "unsupported";
  install.state = "can-prompt";
}

async function renderHome() {
  const view = render(
    <FixedLanguage lang="en">
      <Home />
    </FixedLanguage>,
  );
  // getPushPermission resolves after mount.
  await Promise.resolve();
  await Promise.resolve();
  return view;
}

const follows = (a: Element, b: Element) =>
  Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

beforeEach(() => {
  window.localStorage.clear();
  auth.user = { id: "u1", name: "Ravi", email: "ravi@example.com" };
  push.permission = "granted";
  install.state = "installed";
  sheets.install = false;
  sheets.email = false;
  sp();
});

describe("SP Home order and nudges (SVC-538)", () => {
  // FAILURE CAUGHT: the nudges move back above the job in hand and the money
  // (the ticket's bug: up to three cards stacked over the jobs).
  it("puts the nudges after the status card, jobs and earnings", async () => {
    pushOff();
    auth.user.email = null;
    await renderHome();
    const row = await screen.findByRole("button", { name: "2 things need attention" });
    const card = screen.getByTestId("work-status");
    const jobs = screen.getByTestId("live-jobs");
    const earnings = screen.getByTestId("earnings");
    expect(follows(card, jobs)).toBe(true);
    expect(follows(jobs, earnings)).toBe(true);
    expect(follows(earnings, row)).toBe(true);
  });

  // FAILURE CAUGHT (ticket acceptance 1): push or email left out of the list,
  // or both shown as separate cards.
  it("push off and no email: a single '2 things need attention' row", async () => {
    pushOff();
    auth.user.email = null;
    await renderHome();
    expect(await screen.findByRole("button", { name: "2 things need attention" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(screen.queryByText(PUSH)).toBeNull();
    expect(screen.queryByText(EMAIL)).toBeNull();
  });

  // FAILURE CAUGHT (ticket acceptance 2, D2): an all-done SP still sees a
  // row, or SVC-491's "Account health ✓" survives on Home.
  it("set up, online, with an email: no nudge row and no account-health row", async () => {
    await renderHome();
    expect(screen.queryByText(/need attention/)).toBeNull();
    expect(screen.queryByText(/Account health/)).toBeNull();
    expect(screen.queryByText(CHECKLIST)).toBeNull();
  });

  // FAILURE CAUGHT (tracking Q7): the checklist nudge triggering on the
  // "online" row, so an SP who is simply offline is told twice.
  it("set up but offline: no checklist nudge", async () => {
    sp({ online: false });
    await renderHome();
    expect(screen.queryByText(CHECKLIST)).toBeNull();
    expect(screen.queryByText(/need attention/)).toBeNull();
  });

  // FAILURE CAUGHT (tracking Q8): the only nudge, a rejected KYC, folded behind
  // a tap, so the SP can't see why or where to resubmit.
  it("rejected KYC as the only nudge: reason and resubmit link with no tap", async () => {
    sp({ kyc: "rejected", reason: "Aadhaar photo is blurred" });
    await renderHome();
    expect(screen.getByText(CHECKLIST)).toBeInTheDocument();
    expect(screen.getByText("Reason: Aadhaar photo is blurred")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Resubmit documents/ })).toHaveAttribute(
      "href",
      "/provider/onboarding",
    );
    // All three rows, including online, as before.
    expect(screen.getByText("Online")).toBeInTheDocument();
    expect(screen.queryByText(/need attention/)).toBeNull();
  });

  // FAILURE CAUGHT: services missing no longer counts as a nudge.
  it("no services: the checklist nudge with its fix link", async () => {
    sp({ services: 0 });
    await renderHome();
    expect(screen.getByRole("link", { name: /Choose your services/ })).toBeInTheDocument();
  });

  // FAILURE CAUGHT: the priority order (push, checklist, email) reshuffled.
  it("expanded, the nudges come in priority order", async () => {
    pushOff();
    auth.user.email = null;
    sp({ kyc: "pending" });
    await renderHome();
    await userEvent.click(await screen.findByRole("button", { name: "3 things need attention" }));
    const p = screen.getByText(PUSH);
    const c = screen.getByText(CHECKLIST);
    const e = screen.getByText(EMAIL);
    expect(follows(p, c)).toBe(true);
    expect(follows(c, e)).toBe(true);
  });

  // FAILURE CAUGHT: InstallSheet moved inside the fold, so it unmounts (and
  // closes) when the row collapses, or the push banner stops opening it.
  it("the push banner opens InstallSheet, which stays open when the row folds", async () => {
    pushOff();
    auth.user.email = null;
    await renderHome();
    const row = await screen.findByRole("button", { name: "2 things need attention" });
    await userEvent.click(row);
    await userEvent.click(screen.getByRole("button", { name: new RegExp(PUSH) }));
    expect(sheets.install).toBe(true);
    await userEvent.click(row);
    expect(sheets.install).toBe(true);
  });

  // FAILURE CAUGHT: EmailSheet left inside the email banner, so Add does
  // nothing once the banner lives in the fold, or the sheet dies with it.
  it("Add opens the email sheet, which stays open when the row folds", async () => {
    pushOff();
    auth.user.email = null;
    await renderHome();
    const row = await screen.findByRole("button", { name: "2 things need attention" });
    await userEvent.click(row);
    await userEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(sheets.email).toBe(true);
    await userEvent.click(row);
    expect(sheets.email).toBe(true);
  });

  // FAILURE CAUGHT: Not now snoozes in storage but the page still counts the
  // email nudge (two sources of truth for "showing").
  it("Not now drops the email nudge from the count", async () => {
    pushOff();
    auth.user.email = null;
    await renderHome();
    await userEvent.click(await screen.findByRole("button", { name: "2 things need attention" }));
    await userEvent.click(screen.getByRole("button", { name: "Not now" }));
    expect(screen.queryByText(/need attention/)).toBeNull();
    expect(screen.getByText(PUSH)).toBeInTheDocument();
  });
});
