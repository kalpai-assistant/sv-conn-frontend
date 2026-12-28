/**
 * Pro home drops the "being checked" banner by itself once an admin verifies
 * the Pro (SVC-558). On device it stayed for more than 3 minutes, until the app
 * was reopened.
 *
 * The real `useProMe` runs; only `apiFetch` is faked. That is the point: Pro
 * home has to be the caller that asks for polling.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "@/lib/api";

const { me } = vi.hoisted(() => ({ me: vi.fn() }));

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  apiFetch: (path: string) => {
    if (path === "/pros/me") return me();
    if (path.startsWith("/pros/me/jobs")) return Promise.resolve({ bookings: [], total: 0 });
    return Promise.resolve([]);
  },
}));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (opts: unknown) => opts,
  Link: ({ children }: React.PropsWithChildren) => <a>{children}</a>,
  useNavigate: () => vi.fn(),
}));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }) }));
vi.mock("@/lib/auth-context", () => ({ useAuth: () => ({ user: { id: "pro1" } }) }));
vi.mock("@/components/pro/ProHeader", () => ({ ProHeader: () => null }));
vi.mock("@/hooks/useProHeartbeat", () => ({
  recheckProLocation: vi.fn(),
  useProLocationStatus: () => "granted",
}));
vi.mock("@/hooks/useWorkStatus", () => ({
  useProWorkStatus: () => ({
    isOnline: false,
    loaded: true,
    pending: null,
    canGoOnline: false,
    canGoOffline: true,
    setOnline: vi.fn(),
  }),
}));

import { Route as ProHome } from "@/routes/pro/index";

const Home = (ProHome as unknown as { component: () => React.JSX.Element }).component;
const BANNER = "Your identity is being checked";
const pro = (kyc_status: string) => ({
  id: "p1",
  is_self: false,
  is_online: false,
  kyc_status,
  kyc_rejection_reason: null,
  service_provider: { user_id: "sp", business_name: "Team", business_image_url: null },
});

let client: QueryClient;
beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  me.mockReset().mockResolvedValue(pro("submitted"));
  client = new QueryClient();
});
afterEach(() => {
  client.clear();
  vi.useRealTimers();
});

const wait30s = () => act(() => vi.advanceTimersByTimeAsync(30_000));

async function openHome() {
  render(
    <QueryClientProvider client={client}>
      <Home />
    </QueryClientProvider>,
  );
  await vi.waitFor(() => expect(screen.getByText(BANNER)).toBeInTheDocument());
}

describe("the KYC banner on Pro home", () => {
  // FAILURE CAUGHT: Pro home not asking for the poll, so nothing refetches
  // while a Pro sits on it.
  it("goes within 30 s of the Pro being verified, with nothing tapped", async () => {
    await openHome();
    me.mockResolvedValue(pro("verified"));

    await wait30s();
    await vi.waitFor(() => expect(screen.queryByText(BANNER)).toBeNull());
  });

  // FAILURE CAUGHT: one failed poll blanking the banner or the status card, or
  // ending the polling so the next answer never comes.
  it("survives a failed poll, and still goes on the next one", async () => {
    await openHome();
    me.mockRejectedValueOnce(new ApiError(500, "Internal Server Error"));
    await wait30s();
    expect(me).toHaveBeenCalledTimes(2);
    expect(screen.getByText(BANNER)).toBeInTheDocument();
    expect(screen.getByText("Book a service")).toBeInTheDocument();

    me.mockResolvedValue(pro("verified"));
    await wait30s();
    await vi.waitFor(() => expect(screen.queryByText(BANNER)).toBeNull());
  });
});
