/**
 * Leaving provider onboarding (SVC-554), with the real AuthProvider.
 *
 * A provider who signed in by mistake could not get out of the wizard, and
 * what they typed was still there for the next person on the phone. The real
 * `logout()` runs here, because what is left in storage afterwards depends on
 * its order against the wizard's own save effect.
 */
import { useLayoutEffect, type ReactElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const { me, hooks, mutation } = vi.hoisted(() => ({
  me: {
    id: "sp-a",
    name: "Person A",
    phone: "+910000000000",
    email: null,
    role: "provider",
    i18n_enabled: false,
  },
  hooks: { onAreaStep: null as (() => void) | null },
  mutation: () => ({ mutateAsync: vi.fn().mockResolvedValue(undefined), isPending: false }),
}));

vi.mock("@/hooks/useApi", () => ({
  useProviderProfile: () => ({ data: { kyc_status: "pending", business_name: null } }),
  useUpdateName: mutation,
  useUpdateLanguages: mutation,
  useUploadPhoto: mutation,
  useUpdateBusinessName: mutation,
  useUploadBusinessImage: mutation,
  useSubmitKyc: mutation,
  useSetOnlineStatus: mutation,
  useProviderServices: () => ({ data: [] }),
  useServices: () => ({ data: [] }),
}));
vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  apiFetch: vi.fn(async () => me),
}));
vi.mock("@/lib/fcm", () => ({ clearFcmToken: vi.fn().mockResolvedValue(undefined) }));
vi.mock("@/lib/camera", () => ({
  isNativePlatform: () => false,
  captureNativePhoto: vi.fn(),
  captureLivePhoto: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (opts: { component: unknown }) => opts,
  useNavigate: () => vi.fn(),
}));
vi.mock("framer-motion", () => ({
  AnimatePresence: ({ children }: { children: ReactNode }) => <>{children}</>,
  motion: { div: ({ children }: { children: ReactNode }) => <div>{children}</div> },
}));
vi.mock("@/components/Celebration", () => ({ Celebration: () => null }));
vi.mock("@/components/provider/ServicesPicker", () => ({ ServicesPicker: () => null }));
vi.mock("@/components/provider/PayoutStep", () => ({ PayoutStep: () => null }));
vi.mock("@/components/provider/ServiceAreaStep", () => ({
  ServiceAreaStep: () => {
    useLayoutEffect(() => hooks.onAreaStep?.(), []);
    return <p>area step</p>;
  },
}));

import { Route } from "@/routes/provider/onboarding";
import { setTokens } from "@/lib/api";
import { AuthProvider, useAuth } from "@/lib/auth-context";
import { runBackInterceptors } from "@/lib/back-interceptor";

const Page = (Route as unknown as { component: () => ReactElement }).component;
const KEY_OF_A = "sc_provider_onboarding_sp-a";

let auth: ReturnType<typeof useAuth>;
/** AppGate's part: the wizard while there is a user, sign-in when not. */
function Gate() {
  auth = useAuth();
  return auth.user ? <Page /> : <p>signed out</p>;
}

async function renderSignedIn() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AuthProvider>
        <Gate />
      </AuthProvider>
    </QueryClientProvider>,
  );
  await act(async () => {});
}

const onboardingKeys = () => Object.keys(window.localStorage).filter((k) => /onboarding/.test(k));

beforeEach(() => {
  window.localStorage.clear();
  hooks.onAreaStep = null;
  setTokens("access", "refresh");
  window.localStorage.setItem("eazyserv:user", JSON.stringify(me));
  window.localStorage.setItem(
    KEY_OF_A,
    JSON.stringify({ step: 5, v: 2, name: "Person A", languages: [], celebrated: true }),
  );
});

describe("the draft after a real logout", () => {
  // FAILURE CAUGHT: the draft kept under a key logout doesn't clear.
  it("is gone", async () => {
    await renderSignedIn();
    expect(onboardingKeys()).toEqual([KEY_OF_A]);

    act(() => auth.logout());

    expect(screen.getByText("signed out")).toBeInTheDocument();
    expect(onboardingKeys()).toEqual([]);
  });

  // FAILURE CAUGHT: the save effect writing the draft back. A refused token
  // refresh can call logout() after React has committed a wizard change but
  // before that commit's effects ran; React runs them before it renders the
  // signed-out screen, so the save lands after the storage was cleared.
  // The layout effect of the step going on screen is exactly that moment.
  it("is not written back by a save that was still pending", async () => {
    await renderSignedIn();
    const atLogout: string[][] = [];
    hooks.onAreaStep = () => {
      auth.logout();
      atLogout.push(onboardingKeys());
    };

    act(() => void runBackInterceptors()); // payout → area

    expect(atLogout).toEqual([[]]);
    expect(screen.getByText("signed out")).toBeInTheDocument();
    expect(onboardingKeys()).toEqual([]);
  });
});
