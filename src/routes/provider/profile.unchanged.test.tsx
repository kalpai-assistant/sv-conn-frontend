/**
 * SVC-535 restyled the customer profile through new, opt-in props on parts
 * the provider profile shares: Section, ListRow, LogoutButton,
 * DeleteAccountButton and NotificationsRow. The provider screen (E3, SVC-519)
 * must not move. This renders it with the real shared parts and pins the look
 * each default gives it today, so an opt-in that leaks into a default fails
 * here rather than on a provider's phone.
 *
 * Only data, the router and child screens with their own tests are mocked.
 */
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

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
vi.mock("@/lib/auth-context", () => ({
  useAuth: () => ({
    user: { id: "u1", name: "Ravi", email: null, role: "provider", i18n_enabled: false },
    logout: vi.fn(),
  }),
}));
vi.mock("@/hooks/useApi", () => ({
  useProviderProfile: () => ({ data: { is_online: false, payout_set: false } }),
  useSetOnlineStatus: () => ({ mutateAsync: vi.fn() }),
}));
vi.mock("@/hooks/useTeam", () => ({ useTeam: () => ({ data: [] }) }));
vi.mock("@/hooks/usePro", () => ({ useProJobs: () => ({ data: undefined }) }));
vi.mock("@/lib/fcm", () => ({
  getPushPermission: () => Promise.resolve("granted"),
  enablePushNotifications: vi.fn(),
  disablePushNotifications: vi.fn(),
}));
vi.mock("@/hooks/usePushGate", () => ({
  usePushGate: () => ({ explainUnavailable: () => false, installSheet: null }),
}));
vi.mock("@/components/BackButton", () => ({ BackButton: () => null }));
vi.mock("@/components/provider/EmailSheet", () => ({ EmailSheet: () => null }));
vi.mock("@/components/provider/BusinessSection", () => ({ BusinessSection: () => null }));
vi.mock("@/components/provider/ServicesPicker", () => ({ ServicesPicker: () => null }));
vi.mock("@/components/provider/ProfileHero", () => ({ ProfileHero: () => null }));
vi.mock("@/components/provider/ReferralCard", () => ({ ReferralCard: () => null }));

import i18n from "@/i18n";
import { Route } from "@/routes/provider/profile";

const Page = (Route as unknown as { component: () => React.ReactElement }).component;
const t = i18n.getFixedT("en", "provider");

beforeEach(() => {
  vi.clearAllMocks();
});

describe("provider profile look (unchanged by SVC-535)", () => {
  // FAILURE CAUGHT: Section's label variant (small uppercase, 8 px gap)
  // leaking into the default, so the provider's section titles shrink.
  it("keeps Title-step section headings, 12 px above their content", () => {
    render(<Page />);
    for (const key of [
      "profile.sectionMoney",
      "profile.sectionSettings",
      "profile.sectionAccount",
    ]) {
      const heading = screen.getByRole("heading", { level: 2, name: t(key) });
      expect(heading).toHaveClass("text-base", "font-semibold", "text-foreground");
      expect(heading).not.toHaveClass("uppercase");
      expect(heading).not.toHaveClass("text-xs");
      const region = screen.getByRole("region", { name: t(key) });
      expect(region).toHaveClass("gap-3");
      expect(region).not.toHaveClass("gap-2");
    }
  });

  // FAILURE CAUGHT: ListRow's fixed size leaking into the default, so the
  // provider's caption rows shrink from p-4 to the 56 px row.
  it("keeps p-4 rows", () => {
    render(<Page />);
    const payout = screen.getByRole("link", { name: new RegExp(t("profile.payout")) });
    expect(payout).toHaveClass("p-4");
    expect(payout).not.toHaveClass("min-h-14");
  });

  // FAILURE CAUGHT: NotificationsRow's fixed size leaking into the default,
  // so the provider's "On" grows to text-sm and its row changes height.
  it("keeps the Notifications status at the Caption step", async () => {
    render(<Page />);
    const status = await screen.findByText("On");
    expect(status).toHaveClass("text-xs", "font-medium", "text-success");
    expect(screen.getByRole("button", { name: /notifications/i })).toHaveClass("p-4");
  });

  // FAILURE CAUGHT: the row variant leaking into Logout / Delete's default,
  // so the provider loses the outlined Logout box and the centred Delete.
  it("keeps the outlined Logout button and the centred Delete button", () => {
    render(<Page />);
    const logout = screen.getByRole("button", { name: /^log out$/i });
    expect(logout).toHaveClass("rounded-xl", "border-destructive", "justify-center");
    expect(logout).not.toHaveClass("min-h-14");
    const del = screen.getByRole("button", { name: /delete my account/i });
    expect(del).toHaveClass("rounded-xl", "justify-center", "p-3");
    expect(del).not.toHaveClass("min-h-14");
  });
});
