/**
 * SVC-549: both profile screens moved their rows onto ListRow. Until now only
 * Logout / Delete were pinned (profile.delete-account.test.tsx), so a
 * conversion that dropped or swapped a row's destination would pass. These
 * lock every row's target and the Email row's sheet, and pass on the markup
 * before the conversion as well as after it.
 */
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const proMe = vi.fn();

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (opts: unknown) => opts,
  Link: ({ children, to, ...rest }: React.PropsWithChildren<{ to: string }>) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
  useSearch: () => ({}),
}));
// Stand-ins that show where each shared part was mounted and which look it was
// asked for (SVC-535). Their own behaviour is pinned in their own tests.
vi.mock("@/components/DeleteAccountButton", () => ({
  DeleteAccountButton: ({ variant }: { variant?: string }) => (
    <button data-variant={variant}>Delete my account</button>
  ),
}));
vi.mock("@/components/LogoutButton", () => ({
  LogoutButton: ({ variant }: { variant?: string }) => (
    <button data-variant={variant}>Logout</button>
  ),
}));
vi.mock("@/components/BackButton", () => ({ BackButton: () => null }));
vi.mock("@/components/NotificationsRow", () => ({
  NotificationsRow: ({ size }: { size?: string }) => <div data-size={size}>notifications-row</div>,
}));
vi.mock("@/components/language/LanguageRow", () => ({
  LanguageRow: ({ size }: { size?: string }) => <div data-size={size}>language-row</div>,
}));
vi.mock("@/components/provider/EmailSheet", () => ({
  EmailSheet: ({ open }: { open: boolean }) => (open ? <div>email-sheet</div> : null),
}));
vi.mock("@/hooks/useServiceAlerts", () => ({
  useServiceAlerts: () => ({ data: [{ id: "a1" }, { id: "a2" }] }),
}));
vi.mock("@/components/AddAddressSheet", () => ({ AddAddressSheet: () => null }));
vi.mock("@/components/provider/BusinessSection", () => ({ BusinessSection: () => null }));
vi.mock("@/components/provider/ServicesPicker", () => ({ ServicesPicker: () => null }));
vi.mock("@/components/provider/ProfileHero", () => ({ ProfileHero: () => null }));
vi.mock("@/components/provider/ReferralCard", () => ({ ReferralCard: () => null }));
const authUser = vi.fn();
vi.mock("@/lib/auth-context", () => ({
  useAuth: () => ({ user: authUser(), login: vi.fn(), updateUser: vi.fn() }),
}));
vi.mock("@/hooks/useApi", () => ({
  useAddresses: () => ({ data: [], isLoading: false, isError: false }),
  useProviderProfile: () => ({ data: { is_online: false, payout_set: false } }),
}));
vi.mock("@/hooks/useSelectedAddress", () => ({ useSelectedAddress: () => ({ selected: null }) }));
vi.mock("@/hooks/useTeam", () => ({ useTeam: () => ({ data: [] }) }));
vi.mock("@/hooks/usePro", () => ({
  useProMe: () => ({ data: proMe() }),
  isTeamPro: (me: { is_self: boolean } | null) => !!me && !me.is_self,
}));

import i18n from "@/i18n";
import { Route as ConsumerRoute } from "@/routes/profile";
import { Route as ProviderRoute } from "@/routes/provider/profile";

const pageOf = (route: unknown) => (route as { component: () => React.ReactElement }).component;
const hrefOf = (name: RegExp) => screen.getByRole("link", { name }).getAttribute("href");

beforeEach(() => {
  vi.clearAllMocks();
  proMe.mockReturnValue(null);
  authUser.mockReturnValue({
    id: "u1",
    name: "Asha",
    phone: "+910000000000",
    email: null,
    role: "consumer",
  });
});

describe("consumer profile rows", () => {
  // FAILURE CAUGHT: a converted row losing or swapping its `to`, or the
  // Service alerts count dropped from the trailing slot.
  it("sends each row where it went before", () => {
    const Page = pageOf(ConsumerRoute);
    render(<Page />);

    expect(hrefOf(/Have an invite code\?/)).toBe("/invite");
    expect(hrefOf(/Saved Addresses/)).toBe("/addresses");
    expect(hrefOf(/Service alerts/)).toBe("/service-alerts");
    expect(screen.getByRole("link", { name: /Service alerts/ })).toHaveTextContent("2 active");
    expect(hrefOf(/Help & Support/)).toBe("/support");
    expect(hrefOf(/^About/)).toBe("/about");
    expect(screen.queryByRole("link", { name: /Open Pro app/ })).toBeNull();
  });

  // FAILURE CAUGHT: the Pro / invite pair losing its either-or. A team Pro
  // gets the way back to the Pro app and no invite row.
  it("gives a team Pro the Pro-app row instead of the invite row", () => {
    proMe.mockReturnValue({ is_self: false, service_provider: { business_name: "Sparkle Home" } });
    const Page = pageOf(ConsumerRoute);
    render(<Page />);

    expect(hrefOf(/Open Pro app/)).toBe("/pro");
    expect(screen.getByRole("link", { name: /Open Pro app/ })).toHaveTextContent(
      "Your jobs with Sparkle Home",
    );
    expect(screen.queryByRole("link", { name: /Have an invite code\?/ })).toBeNull();
  });
});

// SVC-535: labelled groups, in the ticket's order, with one row style.
describe("consumer profile groups", () => {
  const region = (name: string) => screen.getByRole("region", { name });
  const follows = (a: Element, b: Element) =>
    !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  const teamPro = { is_self: false, service_provider: { business_name: "Sparkle Home" } };

  // FAILURE CAUGHT: a group missing, unlabelled, or out of the ticket's
  // order (Account, Work, Help & legal, then the unlabelled last card).
  it("labels Account, Work and Help & legal, in that order, then the last card", () => {
    const Page = pageOf(ConsumerRoute);
    render(<Page />);

    const headings = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual(["Asha", "Account", "Work", "Help & legal"]);
    expect(follows(region("Account"), region("Work"))).toBe(true);
    expect(follows(region("Work"), region("Help & legal"))).toBe(true);

    const logout = screen.getByRole("button", { name: "Logout" });
    const del = screen.getByRole("button", { name: "Delete my account" });
    expect(follows(region("Help & legal"), logout)).toBe(true);
    // One card for the two, under no label.
    expect(logout.parentElement).toBe(del.parentElement);
    expect(logout.parentElement).toHaveClass("rounded-xl", "bg-card", "divide-y");
    expect(logout.closest("section")?.getAttribute("aria-labelledby")).toBeFalsy();
  });

  // FAILURE CAUGHT: a row filed in the wrong group, or the Account rows out
  // of the ticket's order (Addresses, Language, Notifications) with Service
  // alerts drifting away from Notifications.
  it("files every row under its group, in order", () => {
    proMe.mockReturnValue(teamPro);
    authUser.mockReturnValue({ ...authUser(), i18n_enabled: true });
    const Page = pageOf(ConsumerRoute);
    render(<Page />);

    const account = region("Account");
    const order = [
      within(account).getByRole("link", { name: /Saved Addresses/ }),
      within(account).getByText("language-row"),
      within(account).getByText("notifications-row"),
      within(account).getByRole("link", { name: /Service alerts/ }),
    ];
    for (let i = 1; i < order.length; i++) expect(follows(order[i - 1], order[i])).toBe(true);

    expect(within(region("Work")).getByRole("link", { name: /Open Pro app/ })).toBeInTheDocument();
    const help = region("Help & legal");
    expect(within(help).getByRole("link", { name: /Help & Support/ })).toBeInTheDocument();
    expect(within(help).getByRole("link", { name: /^About/ })).toBeInTheDocument();
  });

  // FAILURE CAUGHT: the Open Pro app row keeping its primary tint, a second
  // row style inside the Work card (decision a: plain).
  it("puts Open Pro app on a plain card, like every other group", () => {
    proMe.mockReturnValue(teamPro);
    const Page = pageOf(ConsumerRoute);
    render(<Page />);

    const card = screen.getByRole("link", { name: /Open Pro app/ }).parentElement!;
    expect(card).toHaveClass("bg-card", "border-border");
    expect(card).not.toHaveClass("bg-primary/5");
  });

  // FAILURE CAUGHT: the Work group rendered empty (a label over nothing)
  // while the Pro lookup is still loading — the ticket skips a group whose
  // rows are all hidden.
  it("skips Work while it would be empty", () => {
    proMe.mockReturnValue(undefined);
    const Page = pageOf(ConsumerRoute);
    render(<Page />);

    expect(screen.queryByRole("region", { name: "Work" })).toBeNull();
    expect(screen.queryByRole("link", { name: /Have an invite code\?/ })).toBeNull();
    expect(screen.queryByRole("link", { name: /Open Pro app/ })).toBeNull();
    expect(region("Account")).toBeInTheDocument();
  });

  // FAILURE CAUGHT: one row style broken — a row left at the old p-4 size,
  // a shared row not asked for the fixed size, or Logout / Delete left as
  // the outlined buttons.
  it("draws every row at the one 56 px row style", () => {
    proMe.mockReturnValue(teamPro);
    authUser.mockReturnValue({ ...authUser(), i18n_enabled: true });
    const Page = pageOf(ConsumerRoute);
    render(<Page />);

    for (const link of screen.getAllByRole("link")) {
      expect(link).toHaveClass("min-h-14");
      expect(link).not.toHaveClass("p-4");
    }
    expect(screen.getByText("notifications-row")).toHaveAttribute("data-size", "fixed");
    expect(screen.getByText("language-row")).toHaveAttribute("data-size", "fixed");
    expect(screen.getByRole("button", { name: "Logout" })).toHaveAttribute("data-variant", "row");
    expect(screen.getByRole("button", { name: "Delete my account" })).toHaveAttribute(
      "data-variant",
      "row",
    );
  });
});

describe("provider profile rows", () => {
  const t = i18n.getFixedT("en", "provider");

  // FAILURE CAUGHT: a converted row losing or swapping its `to`, or the
  // Email row no longer opening its sheet.
  it("sends each row where it went before, and Email opens its sheet", () => {
    const Page = pageOf(ProviderRoute);
    render(<Page />);

    expect(hrefOf(new RegExp(t("profile.payout")))).toBe("/provider/payout");
    expect(hrefOf(new RegExp(t("profile.location")))).toBe("/provider/location");
    expect(hrefOf(new RegExp(t("profile.team")))).toBe("/provider/team");

    expect(screen.queryByText("email-sheet")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(t("profile.email")) }));
    expect(screen.getByText("email-sheet")).toBeInTheDocument();
  });
});
