/**
 * SVC-491 · ProviderHomeHero unit tests.
 *
 * The hero is the first thing a provider sees 15× a day. Each case names
 * the regression it catches so a drift in the greeting, the stats, or the
 * streak reads as a failure in the diff that caused it.
 */
import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const earningsSummary = vi.fn();
const requestBadge = vi.fn(() => ({ count: 0, label: "" }));

vi.mock("@/hooks/useApi", () => ({
  useEarningsSummary: () => earningsSummary(),
}));
// SVC-439: the hero's avatar carries the unseen service-request badge. The
// hook's own wiring is tested in AccountAvatar.badge.test.tsx.
vi.mock("@/hooks/useServiceRequestBadge", () => ({
  useServiceRequestBadge: () => requestBadge(),
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to, ...rest }: { children: ReactNode; to: string }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));

import { ProviderHomeHero } from "./ProviderHomeHero";

function Wrap({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  earningsSummary.mockReset();
  requestBadge.mockReset();
  requestBadge.mockReturnValue({ count: 0, label: "" });
});

describe("ProviderHomeHero", () => {
  // Catches: "greeting + name + avatar regresses to a bare screen title.
  // Pre-SVC-491 showed 'Provider Home' as the h1 — losing this changes
  // the feel of the app."
  it("renders greeting + provider name as the hero", () => {
    earningsSummary.mockReturnValue({
      data: { lifetime_payout: 0, completed_count: 0 },
      isLoading: false,
      isError: false,
    });

    render(
      <Wrap>
        <ProviderHomeHero name="Rohan Kumar" />
      </Wrap>,
    );

    expect(screen.getByText("Welcome back")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Rohan Kumar" })).toBeInTheDocument();
  });

  // FAILURE CAUGHT (SVC-538): the lifetime and jobs stat cards or the streak
  // line come back to Home. They live on the Earnings tab; on Home they made
  // the hero far taller than 56 px and pushed the online toggle down.
  it("shows no money, stat cards or streak line", () => {
    earningsSummary.mockReturnValue({
      data: { lifetime_payout: 152000, completed_count: 42 },
      isLoading: false,
      isError: false,
    });

    render(
      <Wrap>
        <ProviderHomeHero name="Rohan" />
      </Wrap>,
    );

    expect(screen.queryByText(/₹/)).toBeNull();
    expect(screen.queryByText("42")).toBeNull();
    expect(screen.queryByText(/jobs done|first job/)).toBeNull();
  });

  // FAILURE CAUGHT: a hero redesign drops badgeCount/badgeLabel from the
  // avatar, so an SP's Home (the screen they see most) never shows that a
  // service request was resolved (SVC-439).
  it("badges the avatar with unseen service-request updates", () => {
    earningsSummary.mockReturnValue({
      data: { lifetime_payout: 0, completed_count: 0 },
      isLoading: false,
      isError: false,
    });
    requestBadge.mockReturnValue({ count: 3, label: "Your profile, 3 service request updates" });

    render(
      <Wrap>
        <ProviderHomeHero name="Rohan" />
      </Wrap>,
    );

    expect(screen.getByTestId("account-avatar-badge")).toHaveTextContent("3");
    expect(screen.getByRole("link")).toHaveAccessibleName(
      "Your profile, 3 service request updates",
    );
  });
});
