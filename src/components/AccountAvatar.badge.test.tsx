/**
 * SVC-439: the unseen service-request badge on the SP's account avatar and on
 * the profile's "My service requests" link.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const { apiFetch, auth } = vi.hoisted(() => ({
  apiFetch: vi.fn(),
  auth: { user: { role: "provider" } as { role: string } | null },
}));
vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  apiFetch: (...args: unknown[]) => apiFetch(...args),
}));
vi.mock("@/lib/auth-context", () => ({ useAuth: () => auth, useOptionalAuth: () => auth }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    children,
    className,
    ...rest
  }: React.PropsWithChildren<{ to: string; className?: string; "aria-label"?: string }>) => (
    <a href={to} className={className} aria-label={rest["aria-label"]}>
      {children}
    </a>
  ),
}));

import { AccountAvatar } from "@/components/AccountAvatar";
import { ProviderHomeHero } from "@/components/provider/ProviderHomeHero";
import { MyServiceRequestsLink } from "@/components/provider/service-requests/MyServiceRequestsLink";

let unseen: number;
beforeEach(() => {
  unseen = 2;
  auth.user = { role: "provider" };
  apiFetch.mockReset();
  apiFetch.mockImplementation((path: string) =>
    path === "/providers/me/service-requests/summary"
      ? Promise.resolve({
          pending_count: 0,
          max_pending: 5,
          banned_until: null,
          unseen_resolved_count: unseen,
        })
      : Promise.reject(new Error(`unexpected ${path}`)),
  );
});

function renderWith(ui: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe("AccountAvatar's badge", () => {
  // FAILURE CAUGHT: a "0" bubble on every avatar, or the badge with no
  // accessible name (a screen reader hears "Your profile" and nothing else).
  it("shows the count and names it; 0 shows nothing", () => {
    const { rerender } = render(
      <AccountAvatar to="/provider/profile" badgeCount={2} badgeLabel="Your profile, 2 updates" />,
    );
    expect(screen.getByTestId("account-avatar-badge")).toHaveTextContent("2");
    expect(screen.getByRole("link")).toHaveAccessibleName("Your profile, 2 updates");

    rerender(<AccountAvatar to="/provider/profile" badgeCount={0} badgeLabel="x" />);
    expect(screen.queryByTestId("account-avatar-badge")).toBeNull();
    expect(screen.getByRole("link")).toHaveAccessibleName("Your profile");
  });

  it("caps a big count", () => {
    render(<AccountAvatar to="/provider/profile" badgeCount={14} badgeLabel="x" />);
    expect(screen.getByTestId("account-avatar-badge")).toHaveTextContent("9+");
  });
});

describe("the SP's avatars", () => {
  // FAILURE CAUGHT: the SP Home hero not wired to the summary, so the badge never
  // shows after a resolution.
  it("Home's hero shows the unseen count", async () => {
    renderWith(<ProviderHomeHero name="Ravi" />);
    expect(await screen.findByTestId("account-avatar-badge")).toHaveTextContent("2");
    expect(screen.getByRole("link")).toHaveAccessibleName(
      "Your profile, 2 service request updates",
    );
  });

  // FAILURE CAUGHT: a consumer-role account (customer or team Pro) calling an
  // SP-only endpoint from a shared component (403 noise on every screen).
  it("never asks for the summary when the user isn't a provider", async () => {
    auth.user = { role: "consumer" };
    renderWith(<ProviderHomeHero name="Ravi" />);
    await new Promise((r) => setTimeout(r, 20));
    // The hero also fetches its own earnings summary; only the badge's
    // service-request summary is under test here.
    const paths = apiFetch.mock.calls.map((c) => c[0]);
    expect(paths).not.toContain("/providers/me/service-requests/summary");
    expect(screen.queryByTestId("account-avatar-badge")).toBeNull();
  });

  // FAILURE CAUGHT: a fourth tab or a removed prop leaving one SP tab without
  // the badge, or a consumer / Pro avatar wired to the SP's summary.
  it.each([
    ["@/components/provider/ProviderHomeHero?raw", true],
    ["@/routes/provider/bookings/index?raw", true],
    ["@/routes/provider/earnings?raw", true],
    ["@/components/home/LocationBar?raw", false],
    ["@/routes/bookings?raw", false],
    ["@/routes/cart?raw", false],
    ["@/routes/activity?raw", false],
    ["@/components/pro/ProHeader?raw", false],
    ["@/routes/pro/jobs/index?raw", false],
  ])("%s passes the badge: %s", async (file, badged) => {
    const source = (await import(/* @vite-ignore */ file)).default as unknown as string;
    expect(source.includes("badgeCount=")).toBe(badged);
    expect(source.includes("useServiceRequestBadge")).toBe(badged);
  });
});

describe("My service requests link", () => {
  // FAILURE CAUGHT: the profile link showing no count, so an SP who never
  // looks at the avatar misses a resolution.
  it("shows the unseen count", async () => {
    renderWith(<MyServiceRequestsLink />);
    expect(await screen.findByTestId("my-requests-count")).toHaveTextContent("2");
    expect(screen.getByRole("link")).toHaveAttribute("href", "/provider/service-requests");
  });

  it("shows no count at 0", async () => {
    unseen = 0;
    renderWith(<MyServiceRequestsLink />);
    await waitFor(() => expect(apiFetch).toHaveBeenCalled());
    expect(screen.queryByTestId("my-requests-count")).toBeNull();
  });
});
