/**
 * SVC-508 item 10 · the SP's status pill on Bookings / Earnings.
 *
 * Rendered beside the real card over the real hook and React Query, with only
 * `apiFetch` mocked, because the failure that matters is the two disagreeing.
 */
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const { apiFetch } = vi.hoisted(() => ({ apiFetch: vi.fn() }));
vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  apiFetch,
}));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn() }) }));
vi.mock("@/lib/haptics", () => ({ hapticImpactMedium: vi.fn() }));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => false } }));
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  Link: ({ children, to, ...props }: { children: ReactNode; to: string }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));

import { WorkStatusCard } from "@/components/WorkStatusCard";
import { useSpWorkStatus } from "@/hooks/useWorkStatus";
import { WorkStatusPill } from "./WorkStatusPill";

let server: { kyc_status: string; is_online: boolean };

function Card() {
  return <WorkStatusCard status={useSpWorkStatus()} />;
}

function renderBoth() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <div data-testid="pill">
        <WorkStatusPill />
      </div>
      <div data-testid="card">
        <Card />
      </div>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  server = { kyc_status: "verified", is_online: false };
  apiFetch.mockReset();
  apiFetch.mockImplementation(async (path: string, init?: RequestInit) => {
    if (path === "/providers/me/status") server = { ...server, ...JSON.parse(String(init?.body)) };
    return { ...server };
  });
});

describe("WorkStatusPill", () => {
  // Catches: the pill keeping its own copy of the state, so after a toggle
  // the Bookings tab says "Offline" while Home says "You're online".
  it("agrees with the card after going online and back offline", async () => {
    renderBoth();
    const pill = () => screen.getByTestId("pill");
    await waitFor(() => expect(pill()).toHaveTextContent("Offline"));

    await userEvent.click(screen.getByRole("button", { name: "Go online" }));
    await waitFor(() => expect(pill()).toHaveTextContent("Online"));
    expect(within(screen.getByTestId("card")).getByRole("status")).toHaveTextContent(
      "You're online",
    );

    await userEvent.click(screen.getByRole("button", { name: "Go offline" }));
    const dialog = screen.getByRole("alertdialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Go offline" }));
    await waitFor(() => expect(pill()).toHaveTextContent("Offline"));
    expect(within(screen.getByTestId("card")).getByRole("status")).toHaveTextContent(
      "You're offline",
    );
  });

  // Catches: a guessed "Offline" flashing for an SP who is online before the
  // profile has loaded.
  it("shows nothing until the server has answered, then links to Home", async () => {
    let answer!: (v: unknown) => void;
    apiFetch.mockImplementationOnce(() => new Promise((r) => (answer = r)));
    renderBoth();
    expect(screen.getByTestId("pill")).toBeEmptyDOMElement();

    answer({ kyc_status: "verified", is_online: true });
    const link = await within(screen.getByTestId("pill")).findByRole("link", { name: "Online" });
    expect(link).toHaveAttribute("href", "/provider");
  });
});
