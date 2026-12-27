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
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const { me, hooks, mutation } = vi.hoisted(() => ({
  me: {
    id: "sp-a",
    name: "Person A" as string | null,
    phone: "+910000000000",
    email: null,
    role: "provider",
    i18n_enabled: false,
  },
  hooks: {
    onAreaStep: null as (() => void) | null,
    profile: undefined as Record<string, unknown> | undefined,
    savingName: false,
    setOnline: vi.fn(),
  },
  mutation: () => ({ mutateAsync: vi.fn().mockResolvedValue(undefined), isPending: false }),
}));

vi.mock("@/hooks/useApi", () => ({
  useProviderProfile: () => ({ data: hooks.profile }),
  useUpdateName: () => ({ ...mutation(), isPending: hooks.savingName }),
  useUpdateLanguages: mutation,
  useUploadPhoto: mutation,
  useUpdateBusinessName: mutation,
  useUploadBusinessImage: mutation,
  useSubmitKyc: mutation,
  useSetOnlineStatus: () => ({ mutateAsync: hooks.setOnline }),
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
import { hasStoredAuth, setTokens } from "@/lib/api";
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
  const view = render(
    <QueryClientProvider client={new QueryClient()}>
      <AuthProvider>
        <Gate />
      </AuthProvider>
    </QueryClientProvider>,
  );
  await act(async () => {});
  return view;
}

const onboardingKeys = () => Object.keys(window.localStorage).filter((k) => /onboarding/.test(k));

beforeEach(() => {
  window.localStorage.clear();
  hooks.onAreaStep = null;
  hooks.profile = { kyc_status: "pending", business_name: null, is_online: false };
  hooks.savingName = false;
  hooks.setOnline.mockReset().mockResolvedValue(undefined);
  Object.assign(me, { name: "Person A", i18n_enabled: false });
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

const seed = (draft: Record<string, unknown>) =>
  window.localStorage.setItem(KEY_OF_A, JSON.stringify({ v: 2, celebrated: true, ...draft }));
/** One hardware back press, as main.mobile.tsx runs it. */
const pressBack = () => {
  let handled = false;
  act(() => {
    handled = runBackInterceptors();
  });
  return handled;
};
const dialog = () => screen.queryByRole("alertdialog", { name: "Leave setup?" });
const logOutButton = () => screen.getByRole("button", { name: "Log out" });

describe("Android back on the first screens", () => {
  const HELD: [string, () => void][] = [
    ["KYC not submitted", () => {}],
    [
      "no name yet",
      () => Object.assign(me, { name: null }) && (hooks.profile = { kyc_status: "rejected" }),
    ],
    // Still loading and failed look the same here: no data to decide on.
    ["profile not loaded", () => (hooks.profile = undefined)],
  ];

  // FAILURE CAUGHT: the trap itself. Back falls through to the app's handler,
  // which goes to /provider, and the root guard sends them straight back.
  it.each(HELD.flatMap(([why, set]) => [0, 1].map((step) => [why, step, set] as const)))(
    "offers to leave: %s, step %i",
    async (_why, step, set) => {
      set();
      window.localStorage.setItem("eazyserv:user", JSON.stringify(me));
      seed({ step });
      await renderSignedIn();
      expect(dialog()).not.toBeInTheDocument();

      expect(pressBack()).toBe(true);

      expect(dialog()).toBeInTheDocument();
    },
  );

  // FAILURE CAUGHT: the dialog in the way of a provider who opened setup from
  // Home (Resubmit documents, or no service area). Back takes them Home.
  it.each(["submitted", "rejected", "verified"])(
    "is left to the app for a provider who is free to go: %s",
    async (kyc_status) => {
      hooks.profile = { kyc_status };
      for (const step of [0, 1]) {
        seed({ step });
        const { unmount } = await renderSignedIn();
        expect(pressBack()).toBe(false);
        expect(dialog()).not.toBeInTheDocument();
        unmount();
      }
    },
  );

  // FAILURE CAUGHT: back reopening the dialog instead of closing it, or
  // closing it by remounting the wizard, which loses the step and the text.
  it("closes the dialog on a second press, and Keep going changes nothing", async () => {
    const user = userEvent.setup();
    seed({ step: 1, name: "Typed Name", businessName: "Typed Business" });
    await renderSignedIn();
    const before = window.localStorage.getItem(KEY_OF_A);

    pressBack();
    expect(pressBack()).toBe(true);
    await waitFor(() => expect(dialog()).not.toBeInTheDocument());

    pressBack();
    await user.click(screen.getByRole("button", { name: "Keep going" }));
    await waitFor(() => expect(dialog()).not.toBeInTheDocument());

    expect(screen.getByRole("heading", { name: "Choose your services" })).toBeInTheDocument();
    expect(window.localStorage.getItem(KEY_OF_A)).toBe(before);
    expect(auth.user?.id).toBe("sp-a");
  });

  // FAILURE CAUGHT: the wizard's handler moving above a sheet opened over it,
  // so back opens the dialog behind the language sheet. Registering again on
  // a re-render is how that would happen, so the wizard re-renders here.
  it("closes only the language sheet when it is open", async () => {
    const user = userEvent.setup();
    Object.assign(me, { i18n_enabled: true });
    window.localStorage.setItem("eazyserv:user", JSON.stringify(me));
    seed({ step: 1 });
    await renderSignedIn();
    await user.click(screen.getByRole("button", { name: "Language" }));
    expect(await screen.findByText("Choose your language")).toBeInTheDocument();
    act(() => auth.updateUser({ email: "a@example.test" }));

    expect(pressBack()).toBe(true);

    await waitFor(() => expect(screen.queryByText("Choose your language")).not.toBeInTheDocument());
    expect(dialog()).not.toBeInTheDocument();
  });
});

describe("Log out in the wizard header", () => {
  // FAILURE CAUGHT: a screen without the way out, or one that signs out and
  // drops the draft without asking.
  it.each([0, 1, 2, 3, 4, 5])("is there on step %i and asks first", async (step) => {
    const user = userEvent.setup();
    seed({ step });
    await renderSignedIn();

    await user.click(logOutButton());

    expect(dialog()).toBeInTheDocument();
    expect(auth.user?.id).toBe("sp-a");
  });

  it("is there on the earnings card", async () => {
    seed({ step: 2 });
    await renderSignedIn();
    pressBack();
    expect(await screen.findByRole("heading", { name: "What you could earn" })).toBeInTheDocument();
    expect(logOutButton()).toBeEnabled();
  });

  // FAILURE CAUGHT: a second sign-out flow that skips going offline (SVC-269:
  // the provider keeps getting offers nobody hears), or does it after
  // logout() has dropped the token the call needs.
  it("takes an online provider offline first, then signs out and clears the draft", async () => {
    const user = userEvent.setup();
    hooks.profile = { kyc_status: "verified", is_online: true };
    const signedInAtOffline: boolean[] = [];
    hooks.setOnline.mockImplementation(async () => void signedInAtOffline.push(hasStoredAuth()));
    await renderSignedIn();

    await user.click(logOutButton());
    await user.click(screen.getByRole("button", { name: "Log out" }));

    expect(await screen.findByText("signed out")).toBeInTheDocument();
    expect(hooks.setOnline).toHaveBeenCalledWith(false);
    expect(signedInAtOffline).toEqual([true]);
    expect(onboardingKeys()).toEqual([]);
  });

  // FAILURE CAUGHT: signing out under a save in flight, whose next request
  // then goes out with no session.
  it("is off while the wizard is saving, and back stays put", async () => {
    hooks.savingName = true;
    seed({ step: 1 });
    await renderSignedIn();
    expect(logOutButton()).toBeDisabled();
    expect(pressBack()).toBe(true);
    expect(dialog()).not.toBeInTheDocument();
  });

  // FAILURE CAUGHT: a second tap, or back, acting on the wizard while the
  // go-offline call is still running.
  it("is off while signing out, and back stays put", async () => {
    const user = userEvent.setup();
    hooks.profile = { kyc_status: "verified", is_online: true };
    let finish = () => {};
    hooks.setOnline.mockImplementation(() => new Promise<void>((r) => (finish = r)));
    seed({ step: 3 });
    await renderSignedIn();
    await user.click(logOutButton());
    await user.click(screen.getByRole("button", { name: "Log out" }));
    await waitFor(() => expect(dialog()).not.toBeInTheDocument());

    expect(logOutButton()).toBeDisabled();
    expect(pressBack()).toBe(true);
    expect(screen.getByText("Step 3 of 5")).toBeInTheDocument();

    await act(async () => finish());
    expect(screen.getByText("signed out")).toBeInTheDocument();
  });
});
