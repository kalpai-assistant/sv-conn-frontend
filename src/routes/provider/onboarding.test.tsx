/**
 * Provider onboarding step 1 — the business fields (SVC-337).
 *
 * What matters is what reaches the server: a provider must not get past step 1
 * without a business name, the name must arrive trimmed, and the logo — which
 * is optional — must be uploaded only when one was actually picked. A provider
 * sent back into onboarding after finishing must see the name they already
 * saved, not an empty field that blocks them.
 */
import type { ReactElement, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render as rtlRender, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// SVC-507: the earnings hook reads React Query, which the app always provides.
// The provider is a `wrapper` so a `rerender` keeps the same client and tree.
function render(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return rtlRender(ui, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
}
import userEvent from "@testing-library/user-event";

const updateName = vi.fn();
const updateBusinessName = vi.fn();
const uploadBusinessImage = vi.fn();
const uploadPhoto = vi.fn();
const updateLanguages = vi.fn();
const updateUser = vi.fn();
let profile: Record<string, unknown> | undefined;
let profileLoading = false;

const mutation = (fn: ReturnType<typeof vi.fn>) => ({ mutateAsync: fn, isPending: false });

vi.mock("@/hooks/useApi", () => ({
  useProviderProfile: () => ({ data: profile, isLoading: profileLoading }),
  useUpdateName: () => mutation(updateName),
  useUpdateLanguages: () => mutation(updateLanguages),
  useUploadPhoto: () => mutation(uploadPhoto),
  useUpdateBusinessName: () => mutation(updateBusinessName),
  useUploadBusinessImage: () => mutation(uploadBusinessImage),
  useSubmitKyc: () => mutation(vi.fn()),
  useSetOnlineStatus: () => mutation(vi.fn()),
  useProviderServices: () => ({ data: [] }),
  useServices: () => ({ data: [] }),
}));
vi.mock("@/lib/auth-context", () => ({
  useAuth: () => ({ user: { id: "sp-1", name: "Rohan Kumar" }, updateUser, logout: vi.fn() }),
}));
vi.mock("@/lib/camera", () => ({
  isNativePlatform: () => false,
  captureNativePhoto: vi.fn(),
  captureLivePhoto: vi.fn(),
}));
const navigate = vi.fn();
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (opts: { component: unknown }) => opts,
  useNavigate: () => navigate,
}));
// SVC-507: the earnings card asks for the device pincode on the services
// step's Continue. Null = location denied / unknown → the placeholder.
const devicePincode = vi.fn();
vi.mock("@/lib/device-pincode", () => ({ devicePincode: () => devicePincode() }));
vi.mock("framer-motion", () => ({
  AnimatePresence: ({ children }: { children: ReactNode }) => <>{children}</>,
  motion: { div: ({ children }: { children: ReactNode }) => <div>{children}</div> },
}));
// Later steps pull in maps, payouts and the services list; none is on step 1.
let pickerProps: { locked?: boolean } | undefined;
vi.mock("@/components/provider/ServicesPicker", () => ({
  ServicesPicker: (props: { locked?: boolean }) => {
    pickerProps = props;
    return null;
  },
}));
vi.mock("@/components/provider/PayoutStep", () => ({
  PayoutStep: ({ onDone }: { onDone: () => void }) => (
    <button type="button" onClick={onDone}>
      payout-done
    </button>
  ),
}));
// SVC-511 O1: the area step records the props of each mount. It seeds its pin
// from them once, in `useState`, so the props it mounts with are what counts.
let serviceAreaMounts: Array<Record<string, unknown>> = [];
vi.mock("@/components/provider/ServiceAreaStep", async () => {
  const { useState } = await import("react");
  return {
    ServiceAreaStep: (props: Record<string, unknown>) => {
      useState(() => serviceAreaMounts.push(props));
      return <div data-testid="service-area-mock" />;
    },
  };
});
// SVC-490: celebration overlay on step 5. Mocked to a stable marker so
// tests can assert mount-on-step-5 without pulling the real auto-dismiss
// timer + framer-motion `useReducedMotion` dep into jsdom. SVC-511: it
// records its props, so a test can see which copy onboarding passes.
let celebrationProps: { title?: string; subtitle?: string } | undefined;
vi.mock("@/components/Celebration", () => ({
  Celebration: (props: { title?: string; subtitle?: string }) => {
    celebrationProps = props;
    return <div data-testid="celebration-mock" />;
  },
}));
// SVC-490: haptics fire on forward step transitions + step-5 arrival. The
// wrapper (SVC-398) is a no-op on web; mocking the module lets us assert
// call sites without pulling the native plugin into jsdom.
const hapticImpactLight = vi.fn();
const hapticSuccess = vi.fn();
vi.mock("@/lib/haptics", () => ({
  hapticImpactLight: () => hapticImpactLight(),
  hapticSuccess: () => hapticSuccess(),
}));

import { Route } from "@/routes/provider/onboarding";
import { setTokens } from "@/lib/api";
import { runBackInterceptors } from "@/lib/back-interceptor";

const Page = (Route as unknown as { component: () => ReactElement }).component;

const DRAFT_KEY = "sc_provider_onboarding_sp-1";

function logoFile() {
  return new File([new Uint8Array([137, 80, 78, 71])], "logo.png", { type: "image/png" });
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  // SVC-554: the draft is saved only while there is a session.
  setTokens("access", "refresh");
  // SVC-490: default initial step is now 0 (welcome hero). These step-1
  // tests focus on business-field behaviour, not the welcome screen, so
  // seed a draft at step 1 — mirrors the real resume path for any
  // provider who has moved past the hero once already. The step-0 tests
  // further down clear this seed explicitly.
  window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ step: 1 }));
  profile = { kyc_status: "pending", business_name: null, business_image_url: null };
  profileLoading = false;
  serviceAreaMounts = [];
  for (const fn of [
    updateName,
    updateBusinessName,
    uploadBusinessImage,
    uploadPhoto,
    updateLanguages,
  ]) {
    fn.mockResolvedValue(undefined);
  }
  devicePincode.mockResolvedValue(null);
  // jsdom has no object URLs; the logo preview needs one.
  globalThis.URL.createObjectURL = vi.fn(() => "blob:logo-preview");
  globalThis.URL.revokeObjectURL = vi.fn();
});

describe("onboarding step 1 — business", () => {
  it("does not continue without a business name", async () => {
    const user = userEvent.setup();
    render(<Page />);

    await user.click(screen.getByRole("button", { name: "Continue" }));

    expect(screen.getByText("Please enter your business name.")).toBeInTheDocument();
    expect(screen.getByLabelText("Business name")).toHaveAttribute("aria-invalid", "true");
    expect(updateName).not.toHaveBeenCalled();
    expect(updateBusinessName).not.toHaveBeenCalled();
  });

  it("treats whitespace alone as no business name", async () => {
    const user = userEvent.setup();
    render(<Page />);

    await user.type(screen.getByLabelText("Business name"), "   ");
    await user.click(screen.getByRole("button", { name: "Continue" }));

    expect(screen.getByText("Please enter your business name.")).toBeInTheDocument();
    expect(updateBusinessName).not.toHaveBeenCalled();
  });

  it("saves the business name trimmed and continues without a logo", async () => {
    const user = userEvent.setup();
    render(<Page />);

    await user.type(screen.getByLabelText("Business name"), "  Sparkle Cleaners  ");
    await user.click(screen.getByRole("button", { name: "Continue" }));

    await waitFor(() => expect(updateBusinessName).toHaveBeenCalledWith("Sparkle Cleaners"));
    // The logo is optional: nothing picked, nothing uploaded, and still onward.
    expect(uploadBusinessImage).not.toHaveBeenCalled();
    // SVC-507: "about" is step 2 now, so onward is KYC, step 3.
    await waitFor(() => expect(screen.getByText("Step 3 of 5")).toBeInTheDocument());
  });

  it("uploads the logo when one was picked", async () => {
    const user = userEvent.setup();
    render(<Page />);
    const file = logoFile();

    await user.type(screen.getByLabelText("Business name"), "Sparkle Cleaners");
    await user.upload(screen.getByTestId("logo-file-input"), file);
    await user.click(screen.getByRole("button", { name: "Continue" }));

    await waitFor(() => expect(uploadBusinessImage).toHaveBeenCalledTimes(1));
    expect(uploadBusinessImage).toHaveBeenCalledWith(file);
  });

  it("shows the default logo until one is picked", () => {
    render(<Page />);

    expect(screen.getByRole("img", { name: "Default business logo" })).toBeInTheDocument();
    expect(screen.getByText("Skip this and we'll use this default logo.")).toBeInTheDocument();
  });

  it("restores the business name from the saved draft", () => {
    window.localStorage.setItem(
      DRAFT_KEY,
      JSON.stringify({
        step: 1,
        name: "Rohan Kumar",
        languages: [],
        businessName: "Sparkle Cleaners",
      }),
    );
    render(<Page />);

    expect(screen.getByLabelText("Business name")).toHaveValue("Sparkle Cleaners");
  });

  it("fills in the saved business name for a provider sent back into onboarding", () => {
    // No draft — it is cleared when onboarding finishes — but the server has one.
    profile = {
      kyc_status: "rejected",
      business_name: "Sparkle Cleaners",
      business_image_url: "https://bucket/provider-photos/u/business-1.png",
    };
    render(<Page />);

    expect(screen.getByLabelText("Business name")).toHaveValue("Sparkle Cleaners");
    // And their stored logo, not the default.
    expect(screen.getByRole("img", { name: "Your business logo" })).toHaveAttribute(
      "src",
      "https://bucket/provider-photos/u/business-1.png",
    );
  });

  it("never replaces a draft with the server's business name", () => {
    window.localStorage.setItem(
      DRAFT_KEY,
      JSON.stringify({ step: 1, name: "Rohan Kumar", languages: [], businessName: "New Name" }),
    );
    profile = { kyc_status: "rejected", business_name: "Old Name", business_image_url: null };
    render(<Page />);

    expect(screen.getByLabelText("Business name")).toHaveValue("New Name");
  });
});

// SVC-490 — the welcome hero is the first thing a fresh provider sees. These
// tests lock the failure modes that would make it stop being the first thing
// (regressing to step 1 directly) or stop advancing to the form (regressing
// the CTA).
describe("onboarding step 0 — welcome hero (SVC-490)", () => {
  // Catches: "the welcome hero disappears from a fresh install, step 1
  // becomes the first screen again, we lose the 'what you'll earn' framing."
  it("renders the welcome hero on a fresh install (no draft)", () => {
    window.localStorage.removeItem(DRAFT_KEY);
    render(<Page />);

    expect(
      screen.getByRole("heading", { name: "You're about to earn like a pro" }),
    ).toBeInTheDocument();
    // The business-name field (step 1) should NOT be mounted yet.
    expect(screen.queryByLabelText("Business name")).not.toBeInTheDocument();
    // The numbered stepper label should be hidden on step 0 (welcome is
    // not a step) — if it appeared it'd read "Step 0 of 5".
    expect(screen.queryByText(/^Step \d+ of \d+$/)).not.toBeInTheDocument();
  });

  // Catches: "the hero's 'Start setup' CTA stops advancing to step 1, or
  // worse advances silently to step 2+, skipping the services step (first
  // since SVC-507)."
  it("the CTA advances to step 1, the services step", async () => {
    window.localStorage.removeItem(DRAFT_KEY);
    const user = userEvent.setup();
    render(<Page />);

    await user.click(screen.getByRole("button", { name: "Start setup" }));

    expect(screen.getByRole("heading", { name: "Choose your services" })).toBeInTheDocument();
    expect(screen.getByText("Step 1 of 5")).toBeInTheDocument();
    expect(screen.queryByLabelText("Business name")).not.toBeInTheDocument();
  });

  // Catches: "the earnings copy stops reading as a placeholder and starts
  // claiming a specific service figure — breaks the honesty contract with
  // Tushar's pricing work (SVC-495) that hasn't landed yet."
  it("earnings copy uses the placeholder range, with the rupee-formatted bounds", () => {
    window.localStorage.removeItem(DRAFT_KEY);
    render(<Page />);

    // Placeholder range is ₹8,000–₹25,000/month; formatRupees adds the
    // Indian grouping. The exact literal keeps us honest if the range
    // ever silently shifts.
    expect(
      screen.getByText(/Typical providers earn ₹8,000.*₹25,000 per month\./),
    ).toBeInTheDocument();
  });
});

// SVC-490 — the rejection banner is the only persistent surface showing
// the reviewer's reason during a resubmit. Home's checklist loses it the
// moment the provider taps "Resubmit documents"; without this banner they
// walk back through onboarding blind.
describe("onboarding — rejection banner (SVC-490)", () => {
  it("shows the banner with the reviewer's reason on a rejected profile", () => {
    profile = {
      kyc_status: "rejected",
      business_name: null,
      business_image_url: null,
      kyc_rejection_reason: "Aadhaar back photo was blurry",
    };
    render(<Page />);

    expect(screen.getByText("We need to look at these documents again")).toBeInTheDocument();
    expect(screen.getByText(/Reason: Aadhaar back photo was blurry\./)).toBeInTheDocument();
  });

  // Catches: regressed null-check; printing "Reason: " alone reads as
  // a broken template, not a legacy row that predates the reason field.
  it("hides the Reason line when `kyc_rejection_reason` is null (legacy)", () => {
    profile = {
      kyc_status: "rejected",
      business_name: null,
      business_image_url: null,
      kyc_rejection_reason: null,
    };
    render(<Page />);

    // Title still renders; no bare "Reason: " artifact.
    expect(screen.getByText("We need to look at these documents again")).toBeInTheDocument();
    expect(screen.queryByText(/Reason:/)).not.toBeInTheDocument();
  });

  it("does not show the banner for a non-rejected profile", () => {
    profile = {
      kyc_status: "pending",
      business_name: null,
      business_image_url: null,
    };
    render(<Page />);

    expect(screen.queryByText("We need to look at these documents again")).not.toBeInTheDocument();
  });
});

// SVC-490 — haptic firing is the physical proof a step transition
// landed. These tests mock `@/lib/haptics` so we can assert each path
// without the native plugin; the wrapper itself is tested in SVC-398.
describe("onboarding — haptics (SVC-490)", () => {
  // Catches: "forward step haptic never fires — tapping Start setup on
  // the welcome hero feels dead, losing the physical commitment cue."
  it("fires a Light impact when the welcome CTA advances to step 1", async () => {
    window.localStorage.removeItem(DRAFT_KEY);
    const user = userEvent.setup();
    render(<Page />);

    await user.click(screen.getByRole("button", { name: "Start setup" }));

    expect(hapticImpactLight).toHaveBeenCalledTimes(1);
  });

  // Catches: "Success haptic never fires on step 5 arrival — the
  // celebration overlay plays visually but through-pocket the moment
  // is silent."
  it("fires a Success haptic when the provider lands on step 5", () => {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ step: 5, v: 2 }));
    render(<Page />);

    expect(hapticSuccess).toHaveBeenCalledTimes(1);
  });

  // Catches: "haptic fires on resume too — a provider reopening at
  // step 1 feels a success buzz for doing nothing."
  it("does not fire a Light haptic on initial mount at step 1 (resumed draft)", () => {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ step: 1 }));
    render(<Page />);

    expect(hapticImpactLight).not.toHaveBeenCalled();
  });
});

// SVC-490 — step 5 is the one moment of arrival in the whole wizard. The
// Celebration overlay fires once on transition from step 4 → 5 (or on
// a resumed draft already at step 5, which still counts as "just arrived"
// per this render). It MUST NOT re-fire on every mount of step 5 or on
// draft-persisted re-renders that keep step=5 — otherwise a provider
// resuming the dashboard-choice screen sees confetti every launch.
describe("onboarding step 5 — celebration overlay (SVC-490)", () => {
  // Catches: "the overlay never fires at all, step 5 reads as a plain
  // settings screen rather than the end of a wizard."
  it("mounts the celebration overlay when the provider reaches step 5", () => {
    // Step 5 is payout, the last step, since SVC-507.
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ step: 5, v: 2 }));
    render(<Page />);

    expect(screen.getByTestId("celebration-mock")).toBeInTheDocument();
  });

  // Catches: "overlay fires on every step too — confetti on name entry,
  // confetti on KYC capture, broken feeling of occasion."
  it("does not mount the celebration overlay on earlier steps", () => {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ step: 2 }));
    render(<Page />);

    expect(screen.queryByTestId("celebration-mock")).not.toBeInTheDocument();
  });
});

// SVC-490 — the KYC trust block is the single piece of framing between
// "Verify your identity" and three camera buttons asking for a government
// ID. If it regresses, the pre-Phase-1 cold-ask drop-off returns.
describe("onboarding step 2 — KYC trust block (SVC-490)", () => {
  it("renders the lock-icon reassurance above the camera tiles", () => {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ step: 2 }));
    render(<Page />);

    // Both sentences present, under a heading that names the contract.
    expect(screen.getByText("These documents are private")).toBeInTheDocument();
    expect(
      screen.getByText(
        /Only our verification team will see them\. Customers never see your Aadhaar\./,
      ),
    ).toBeInTheDocument();
  });
});

// SVC-507 — services first, then the earnings card, then "about". A provider
// who started under the old order (services last) still gets to services
// exactly once, and is not walked through finished steps again.
describe("onboarding services step + earnings card (SVC-507)", () => {
  // Catches: the card blocking onboarding when the location is denied, or
  // showing nothing instead of the placeholder.
  it("services → card with the placeholder when location is denied → about", async () => {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ step: 1, v: 2 }));
    const user = userEvent.setup();
    render(<Page />);

    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(devicePincode).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole("heading", { name: "What you could earn" })).toBeInTheDocument();
    expect(
      await screen.findByText(/Typical providers earn ₹8,000.*₹25,000 per month\./),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByLabelText("Business name")).toBeInTheDocument();
    expect(screen.getByText("Step 2 of 5")).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  // Catches: the services picker still locked for an unverified provider,
  // which is everyone at step 1 (KYC comes later now).
  it("the picker is not locked before KYC", () => {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ step: 1, v: 2 }));
    pickerProps = undefined;
    render(<Page />); // profile.kyc_status is "pending" (beforeEach)
    const got = pickerProps as { locked?: boolean } | undefined;
    expect(got).toBeDefined();
    expect(got?.locked).toBeFalsy();
  });

  // Catches: an old draft at old step 5 (services, the end of the old flow)
  // being sent on to about / KYC / area / payout again after services.
  it("an old-order draft at step 5 finishes after the services step", async () => {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ step: 5, name: "Rohan Kumar" }));
    const user = userEvent.setup();
    render(<Page />);

    expect(screen.getByRole("heading", { name: "Choose your services" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await screen.findByRole("heading", { name: "What you could earn" });
    await user.click(screen.getByRole("button", { name: "Continue" }));

    expect(navigate).toHaveBeenCalledWith({ to: "/provider" });
  });

  // Catches: a provider who started under the old order (mid-flow at old
  // step 4, payout) finishing without ever picking a service.
  it("an old-order draft at payout goes to services before finishing", async () => {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ step: 4, name: "Rohan Kumar" }));
    const user = userEvent.setup();
    render(<Page />);

    await user.click(screen.getByRole("button", { name: "payout-done" }));
    expect(navigate).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: "Choose your services" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Continue" }));
    await screen.findByRole("heading", { name: "What you could earn" });
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(navigate).toHaveBeenCalledWith({ to: "/provider" });
  });

  // Catches: a fresh provider who has done services finishing at payout
  // being sent back to services in a loop.
  it("a fresh provider finishes at payout once services are done", async () => {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ step: 5, v: 2, servicesDone: true }));
    const user = userEvent.setup();
    render(<Page />);

    await user.click(screen.getByRole("button", { name: "payout-done" }));
    expect(navigate).toHaveBeenCalledWith({ to: "/provider" });
  });
});

// SVC-511 Part A — the wizard moves with `setStep`, not router history, so
// without its own back interceptor the app-level handler finds nothing to pop
// and sends the provider to /provider mid-wizard (after KYC), or the gate
// bounces them straight back (before KYC) and back looks dead.
describe("onboarding — Android back (SVC-511)", () => {
  /** One hardware back press, as main.mobile.tsx runs it. */
  function pressBack(): boolean {
    let handled = false;
    act(() => {
      handled = runBackInterceptors();
    });
    return handled;
  }

  // FAILURE CAUGHT: no interceptor registered (back exits to /provider from
  // payout), or a hop that skips a screen — e.g. About straight to services,
  // losing the earnings card — or that navigates instead of stepping.
  it("walks payout → area → KYC → About → earnings card → services, one screen per press", async () => {
    window.localStorage.setItem(
      DRAFT_KEY,
      JSON.stringify({ step: 5, v: 2, servicesDone: true, celebrated: true }),
    );
    render(<Page />);
    expect(screen.getByText("Step 5 of 5")).toBeInTheDocument();

    expect(pressBack()).toBe(true);
    expect(screen.getByText("Step 4 of 5")).toBeInTheDocument();

    expect(pressBack()).toBe(true);
    expect(screen.getByRole("heading", { name: "Verify your identity" })).toBeInTheDocument();

    expect(pressBack()).toBe(true);
    expect(screen.getByRole("heading", { name: "Tell us about you" })).toBeInTheDocument();

    expect(pressBack()).toBe(true);
    expect(await screen.findByRole("heading", { name: "What you could earn" })).toBeInTheDocument();

    expect(pressBack()).toBe(true);
    expect(screen.getByRole("heading", { name: "Choose your services" })).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  // FAILURE CAUGHT: the interceptor swallowing back on the first screens, so
  // the app-level handler never runs and the provider cannot leave (AC5).
  // SVC-554: only for a provider the root guard lets go; one it holds here is
  // asked instead (onboarding-exit.test.tsx).
  it("does not handle back on services or on the welcome screen once KYC is in", () => {
    profile = { ...profile, kyc_status: "rejected" };
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ step: 1, v: 2 }));
    const { unmount } = render(<Page />);
    expect(pressBack()).toBe(false);
    expect(screen.getByRole("heading", { name: "Choose your services" })).toBeInTheDocument();
    unmount();

    window.localStorage.removeItem(DRAFT_KEY);
    render(<Page />);
    expect(pressBack()).toBe(false);
    expect(
      screen.getByRole("heading", { name: "You're about to earn like a pro" }),
    ).toBeInTheDocument();
  });

  // FAILURE CAUGHT: a missing effect cleanup leaves the wizard's interceptor
  // registered after onboarding finishes, swallowing back on /provider.
  it("stops handling back once the wizard unmounts", () => {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ step: 3, v: 2 }));
    const { unmount } = render(<Page />);
    expect(pressBack()).toBe(true);

    unmount();
    expect(pressBack()).toBe(false);
  });

  // FAILURE CAUGHT: the About step losing its in-page Back (AC3), leaving no
  // visible way back to the services picked on step 1.
  it("About has a Back button that returns to the earnings card", async () => {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ step: 2, v: 2 }));
    const user = userEvent.setup();
    render(<Page />);

    await user.click(screen.getByRole("button", { name: "Back" }));

    expect(await screen.findByRole("heading", { name: "What you could earn" })).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  // FAILURE CAUGHT: a provider resumed on About has never been located this
  // run; going back to the earnings card without asking leaves it on its
  // "working it out" spinner for good.
  it("asks for the pincode when back reaches the earnings card after a resume", async () => {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ step: 2, v: 2 }));
    const user = userEvent.setup();
    render(<Page />);
    expect(devicePincode).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Back" }));

    expect(devicePincode).toHaveBeenCalledTimes(1);
  });
});

// SVC-511 Parts B and C — the arrival celebration on payout.
describe("onboarding — arrival celebration copy and latch (SVC-511)", () => {
  // FAILURE CAUGHT: the overlay rendered with no props falls back to the
  // consumer booking copy, "Booking confirmed!" / "Your pro is on the way" (AC7).
  it("passes the onboarding copy, not the booking defaults", () => {
    celebrationProps = undefined;
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ step: 5, v: 2 }));
    render(<Page />);

    expect(screen.getByTestId("celebration-mock")).toBeInTheDocument();
    const got = celebrationProps as { title?: string; subtitle?: string } | undefined;
    expect(got?.title).toBe("You're all set!");
    expect(got?.subtitle).toBe("One last step: how should we pay you?");
  });

  // FAILURE CAUGHT: a per-mount latch (a bare ref) re-firing the confetti and
  // the success buzz every time the app reopens on payout (AC10).
  it("does not celebrate again on a draft that already celebrated", () => {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ step: 5, v: 2, celebrated: true }));
    render(<Page />);

    expect(screen.queryByTestId("celebration-mock")).not.toBeInTheDocument();
    expect(hapticSuccess).not.toHaveBeenCalled();
  });

  // FAILURE CAUGHT: `celebrated` left out of the rebuilt draft object, or out
  // of the save effect's deps, so the next save erases it and a reopen
  // celebrates again.
  it("remembers the celebration, so a remount on payout stays quiet", () => {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ step: 5, v: 2 }));
    const { unmount } = render(<Page />);
    expect(screen.getByTestId("celebration-mock")).toBeInTheDocument();
    unmount();

    render(<Page />);
    expect(screen.queryByTestId("celebration-mock")).not.toBeInTheDocument();
    expect(hapticSuccess).toHaveBeenCalledTimes(1);
  });
});

// SVC-511 O1: back from payout, the area step must open on the area the
// provider already saved, not on the fallback city with Continue disabled.
describe("onboarding — the area step opens on the saved service area (SVC-511)", () => {
  const savedArea = {
    kyc_status: "submitted",
    service_area_lat: 12.9731,
    service_area_lng: 77.5951,
    service_area_radius_km: 7,
  };

  // FAILURE CAUGHT: onboarding renders ServiceAreaStep with no initial props,
  // so a provider who goes back from payout sees "showing Bangalore" and a
  // disabled Continue, and must re-pick an area they already saved (device O1).
  it("passes the saved centre and radius to the area step", () => {
    profile = savedArea;
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ step: 4, v: 2 }));
    render(<Page />);

    expect(serviceAreaMounts).toHaveLength(1);
    expect(serviceAreaMounts[0]).toMatchObject({
      initialLat: 12.9731,
      initialLng: 77.5951,
      initialRadiusKm: 7,
    });
  });

  // FAILURE CAUGHT: the fix inventing a seed (0,0, or the fallback city as a
  // "saved" centre) for a provider who has none, which the step would accept
  // as a confirmed pin and let them save without touching the map.
  it("leaves the step unseeded for a provider with no saved area", () => {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ step: 4, v: 2 }));
    render(<Page />);

    expect(serviceAreaMounts).toHaveLength(1);
    expect(serviceAreaMounts[0].initialLat ?? null).toBeNull();
    expect(serviceAreaMounts[0].initialLng ?? null).toBeNull();
    expect(serviceAreaMounts[0].initialRadiusKm).toBeUndefined();
  });

  // FAILURE CAUGHT: the step mounting while the profile is still loading. It
  // seeds its pin once, so a profile that arrives a moment later is ignored
  // and the provider gets the unseeded step anyway (a cold start on step 4).
  it("waits for the profile before mounting the step, then seeds it", () => {
    profile = undefined;
    profileLoading = true;
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ step: 4, v: 2 }));
    const { rerender } = render(<Page />);
    expect(screen.queryByTestId("service-area-mock")).not.toBeInTheDocument();

    profile = savedArea;
    profileLoading = false;
    rerender(<Page />);

    expect(serviceAreaMounts).toHaveLength(1);
    expect(serviceAreaMounts[0]).toMatchObject({ initialLat: 12.9731, initialLng: 77.5951 });
  });

  // FAILURE CAUGHT: gating on "profile present" instead of "profile loading",
  // which strands a provider on a spinner for good when /providers/me fails.
  it("still shows the step, unseeded, when the profile failed to load", () => {
    profile = undefined;
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ step: 4, v: 2 }));
    render(<Page />);

    expect(screen.getByTestId("service-area-mock")).toBeInTheDocument();
    expect(serviceAreaMounts[0].initialLat ?? null).toBeNull();
  });
});
