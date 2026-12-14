/**
 * SVC-549: both profile screens moved their rows onto ListRow. Until now only
 * Logout / Delete were pinned (profile.delete-account.test.tsx), so a
 * conversion that dropped or swapped a row's destination would pass. These
 * lock every row's target and the Email row's sheet, and pass on the markup
 * before the conversion as well as after it.
 */
import { fireEvent, render, screen } from "@testing-library/react";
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
vi.mock("@/components/DeleteAccountButton", () => ({ DeleteAccountButton: () => null }));
vi.mock("@/components/LogoutButton", () => ({ LogoutButton: () => null }));
vi.mock("@/components/BackButton", () => ({ BackButton: () => null }));
vi.mock("@/components/NotificationsRow", () => ({ NotificationsRow: () => null }));
vi.mock("@/components/language/LanguageRow", () => ({ LanguageRow: () => null }));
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
vi.mock("@/lib/auth-context", () => ({
  useAuth: () => ({
    user: { id: "u1", name: "Asha", phone: "+910000000000", email: null, role: "consumer" },
    login: vi.fn(),
    updateUser: vi.fn(),
  }),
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
