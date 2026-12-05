/**
 * SVC-508 item 10 · the online/offline hooks behind the status card and pill.
 *
 * Real React Query, with only `apiFetch` and the native bridge mocked. The
 * hook's job is the contract between the server and every screen that shows
 * the status, so each case names the failure it catches.
 */
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const { apiFetch, toast, navigate, appState, askForProLocation, recheckProLocation } = vi.hoisted(
  () => ({
    apiFetch: vi.fn(),
    toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
    navigate: vi.fn(),
    appState: { listener: null as null | ((s: { isActive: boolean }) => void) },
    askForProLocation: vi.fn(() => Promise.resolve()),
    recheckProLocation: vi.fn(() => Promise.resolve()),
  }),
);

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  apiFetch,
}));
vi.mock("sonner", () => ({ toast }));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => navigate }));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => true } }));
vi.mock("@capacitor/app", () => ({
  App: {
    addListener: vi.fn(async (_event: string, cb: (s: { isActive: boolean }) => void) => {
      appState.listener = cb;
      return { remove: vi.fn() };
    }),
  },
}));
vi.mock("@/lib/pro-location", () => ({ askForProLocation }));
vi.mock("@/hooks/useProHeartbeat", () => ({ recheckProLocation }));

import { ApiError } from "@/lib/api";
import type { ProMe } from "@/hooks/usePro";
import { useProWorkStatus, useSpWorkStatus } from "./useWorkStatus";

type Profile = { kyc_status: string; is_online: boolean };
let server: Profile;

function wrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
}

const statusWrites = () =>
  apiFetch.mock.calls.filter(([path]) => path === "/providers/me/status").length;

beforeEach(() => {
  server = { kyc_status: "verified", is_online: false };
  appState.listener = null;
  apiFetch.mockReset();
  apiFetch.mockImplementation(async (path: string, init?: RequestInit) => {
    if (path === "/providers/me") return { ...server };
    if (path === "/providers/me/status") {
      server = { ...server, ...JSON.parse(String(init?.body)) };
      return { ...server };
    }
    throw new Error(`unexpected ${path}`);
  });
});
afterEach(() => vi.clearAllMocks());

describe("useSpWorkStatus", () => {
  // Catches: the card or pill showing the optimistic target and staying there
  // when the PATCH fails, so the SP believes they're online and gets no jobs.
  // Also catches the raw "Failed to fetch" leaking into the toast.
  it("a failed write leaves the server's state and says so in our words", async () => {
    const { result } = renderHook(() => useSpWorkStatus(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.loaded).toBe(true));
    apiFetch.mockImplementationOnce(() => Promise.reject(new TypeError("Failed to fetch")));

    let ok = true;
    await act(async () => {
      ok = await result.current.setOnline(true);
    });

    expect(ok).toBe(false);
    expect(result.current.isOnline).toBe(false);
    expect(result.current.pending).toBeNull();
    expect(toast.error).toHaveBeenCalledWith("Couldn't update your status. Please try again.");
  });

  // Catches: a server refusal reason (4xx detail is user copy) being hidden
  // behind the generic line, and a 5xx's "API error: 500" leaking through.
  it.each([
    [new ApiError(403, "Your account is on hold."), "Your account is on hold."],
    [new ApiError(500, "API error: 500"), "Couldn't update your status. Please try again."],
  ])("a %s shows %j", async (err, shown) => {
    const { result } = renderHook(() => useSpWorkStatus(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.loaded).toBe(true));
    apiFetch.mockImplementationOnce(() => Promise.reject(err));

    await act(async () => {
      await result.current.setOnline(true);
    });

    expect(toast.error).toHaveBeenCalledWith(shown);
  });

  // Catches: losing SVC-257's route to the wizard when the item 10 handler
  // was rewritten; the SP would get a dead-end toast instead.
  it("SERVICE_AREA_MISSING still sends the SP to onboarding", async () => {
    const { result } = renderHook(() => useSpWorkStatus(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.loaded).toBe(true));
    apiFetch.mockImplementationOnce(() =>
      Promise.reject(new ApiError(400, "x", undefined, "SERVICE_AREA_MISSING")),
    );

    await act(async () => {
      await result.current.setOnline(true);
    });

    expect(toast.error).toHaveBeenCalledWith("Set your service area to start getting jobs.");
    expect(navigate).toHaveBeenCalledWith({ to: "/provider/onboarding" });
  });

  // Catches: two readers of the status (the card on Home, the pill or
  // Logout's write elsewhere) each holding their own copy and disagreeing
  // during and after a toggle.
  it("two readers see the same write in flight and the same result", async () => {
    let release!: () => void;
    const { result } = renderHook(() => ({ a: useSpWorkStatus(), b: useSpWorkStatus() }), {
      wrapper: wrapper(),
    });
    await waitFor(() => expect(result.current.a.loaded).toBe(true));
    const real = apiFetch.getMockImplementation()!;
    apiFetch.mockImplementationOnce(
      (path: string, init?: RequestInit) =>
        new Promise((resolve) => {
          release = () => resolve(real(path, init));
        }),
    );

    let done!: Promise<boolean>;
    act(() => {
      done = result.current.a.setOnline(true);
    });
    await waitFor(() => expect(result.current.b.pending).toBe(true));
    expect(result.current.b.isOnline).toBe(false);

    await act(async () => {
      release();
      await done;
    });
    await waitFor(() => expect(result.current.b.isOnline).toBe(true));
    expect(result.current.a.isOnline).toBe(true);
    expect(result.current.b.pending).toBeNull();
  });

  // Catches: an unverified SP getting a live "Go online" that the broadcast
  // would never honour.
  it("an unverified SP can't go online, and no request is sent", async () => {
    server = { kyc_status: "submitted", is_online: false };
    const { result } = renderHook(() => useSpWorkStatus(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.loaded).toBe(true));

    expect(result.current.canGoOnline).toBe(false);
    await act(async () => {
      expect(await result.current.setOnline(true)).toBe(false);
    });
    expect(statusWrites()).toBe(0);
  });

  // Catches: an SP whose KYC lapsed while online being stuck online with a
  // greyed-out button (the old CTA disabled everything below "verified").
  it("an unverified SP who is online can still go offline", async () => {
    server = { kyc_status: "rejected", is_online: true };
    const { result } = renderHook(() => useSpWorkStatus(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.loaded).toBe(true));

    await act(async () => {
      expect(await result.current.setOnline(false)).toBe(true);
    });
    expect(statusWrites()).toBe(1);
    await waitFor(() => expect(result.current.isOnline).toBe(false));
  });

  // Catches (SVC-155 AC 3): the resume listener writing the status. Coming
  // back to the app must refresh what's shown, never go online or offline.
  it("returning to the app refetches the status and never writes it", async () => {
    const { result } = renderHook(() => useSpWorkStatus(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.loaded).toBe(true));
    await waitFor(() => expect(appState.listener).not.toBeNull());
    // Changed elsewhere (another device, the admin) while backgrounded.
    server = { ...server, is_online: true };

    act(() => appState.listener!({ isActive: true }));

    await waitFor(() => expect(result.current.isOnline).toBe(true));
    expect(statusWrites()).toBe(0);
  });
});

describe("useProWorkStatus", () => {
  const me = (over: Partial<ProMe>) =>
    ({ kyc_status: "verified", is_online: false, ...over }) as ProMe;

  beforeEach(() => {
    apiFetch.mockImplementation(async (_path: string, init?: RequestInit) => ({
      is_online: JSON.parse(String(init?.body)).is_online,
    }));
  });

  // Catches: losing proOnlineSwitch's rule in the move to the shared card.
  // An unverified Pro still online must be able to switch off.
  it("an unverified Pro who is online can still go offline", async () => {
    const { result } = renderHook(
      () => useProWorkStatus(me({ kyc_status: "rejected", is_online: true })),
      {
        wrapper: wrapper(),
      },
    );

    expect(result.current.canGoOffline).toBe(true);
    expect(result.current.canGoOnline).toBe(false);
    await act(async () => {
      expect(await result.current.setOnline(false)).toBe(true);
    });
    expect(apiFetch).toHaveBeenCalledWith("/pros/me/online", {
      method: "POST",
      body: JSON.stringify({ is_online: false }),
    });
  });

  // Catches: the location ask moving before the write, or a location failure
  // being reported as a failed toggle (the Pro is online either way).
  it("asks for location only after going online, and its failure isn't a failed toggle", async () => {
    askForProLocation.mockRejectedValueOnce(new Error("denied"));
    const { result } = renderHook(() => useProWorkStatus(me({})), { wrapper: wrapper() });

    let ok = false;
    await act(async () => {
      ok = await result.current.setOnline(true);
    });

    expect(ok).toBe(true);
    expect(askForProLocation).toHaveBeenCalledTimes(1);
    expect(apiFetch.mock.invocationCallOrder[0]).toBeLessThan(
      askForProLocation.mock.invocationCallOrder[0],
    );
    expect(toast.error).not.toHaveBeenCalled();
  });
});
