/**
 * SVC-537 — the branded phone step: logo, name, illustration, promise.
 *
 * Login is the first screen anyone sees. What it shows depends on who is
 * signing in, and that split is what these tests lock:
 *
 * - the logo and "EazyServ" show in every mode;
 * - the illustration and the customer promise ("Verified pros · Upfront
 *   prices") show only on a plain customer sign-in — a price promise is not
 *   for a provider joining, a team invitee, or an owner signing in;
 * - the promise names no city (the app will expand beyond Pune) and no time
 *   (Vipul: never promise time anywhere);
 * - while the keyboard is open the middle block goes, and the field and
 *   Send OTP stay.
 */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api";

const apiFetch = vi.fn();
let keyboardOpen = false;

vi.mock("@/lib/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
  return {
    ...actual,
    API_BASE_URL: "/api/v1",
    apiFetch: (...args: unknown[]) => apiFetch(...args),
  };
});

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
}));

vi.mock("@/lib/auth-context", () => ({
  useAuth: () => ({ login: vi.fn() }),
}));

// Touches Capacitor globals that do not exist in jsdom.
vi.mock("@/lib/back-interceptor", () => ({
  pushBackInterceptor: () => () => {},
}));

// jsdom has no visualViewport, so the real hook is always false.
vi.mock("@/hooks/useSoftKeyboardOpen", () => ({
  useSoftKeyboardOpen: () => keyboardOpen,
}));

import { AuthFlow } from "@/components/AuthFlow";

const PROMISE_TITLE = "Verified pros · Upfront prices";
const PROMISE_SUBTITLE = "Book trusted home services near you";

const logo = () => document.querySelector('img[src="/logo-mark.png"]');
const illustration = () => screen.queryByTestId("login-illustration");

function expectBrand() {
  expect(logo()).not.toBeNull();
  expect(screen.getByText("EazyServ")).toBeInTheDocument();
}

function expectNoPromise() {
  expect(illustration()).not.toBeInTheDocument();
  expect(screen.queryByText(PROMISE_TITLE)).not.toBeInTheDocument();
  expect(screen.queryByText(PROMISE_SUBTITLE)).not.toBeInTheDocument();
}

/** Invite mode, a provider's number refused, then "Sign in to your business account". */
async function renderInviteOwnerSignIn() {
  apiFetch.mockImplementation((path: string) => {
    if (path === "/auth/send-otp") return Promise.resolve({});
    if (path === "/auth/verify-otp") {
      return Promise.reject(new ApiError(400, "x", undefined, "ROLE_MISMATCH"));
    }
    return Promise.reject(new Error(`unexpected call: ${path}`));
  });
  const user = userEvent.setup();
  render(<AuthFlow onComplete={() => {}} invite />);
  await user.type(screen.getByPlaceholderText("98765 43210"), "9876500001");
  await user.click(screen.getByRole("button", { name: /send otp/i }));
  await screen.findByText(/verify otp/i);
  await user.type(document.querySelector("input[autocomplete='one-time-code']")!, "123456");
  await user.click(
    await screen.findByRole("button", { name: /sign in to your business account/i }),
  );
  await screen.findByRole("heading", { name: /sign in to your business account/i });
}

describe("AuthFlow branded phone step (SVC-537)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    keyboardOpen = false;
  });

  describe("customer sign-in", () => {
    it("shows the logo, the name, the illustration and both promise lines", () => {
      render(<AuthFlow onComplete={() => {}} />);

      expectBrand();
      // Keyboard closed: full top padding and the padded middle.
      expect(screen.getByTestId("login-column")).toHaveClass("pt-12");
      expect(screen.getByTestId("login-middle")).toHaveClass("py-6");
      // alt="": the word "EazyServ" sits beside it, so a screen reader would
      // otherwise announce the brand twice.
      expect(logo()).toHaveAttribute("alt", "");
      expect(illustration()).toBeInTheDocument();
      expect(screen.getByText(PROMISE_TITLE)).toBeInTheDocument();
      expect(screen.getByText(PROMISE_SUBTITLE)).toBeInTheDocument();
    });

    it("promises no city and no time", () => {
      // FAILURE CAUGHT: the copy drifts back to the ticket's "in Pune" (the
      // app will expand) or picks up a time promise Vipul ruled out.
      render(<AuthFlow onComplete={() => {}} />);

      const promise = `${screen.getByText(PROMISE_TITLE).textContent} ${
        screen.getByText(PROMISE_SUBTITLE).textContent
      }`;
      expect(promise).not.toMatch(/\b(pune|bangalore|bengaluru|mumbai)\b/i);
      expect(promise).not.toMatch(/\b(minutes?|mins?|hours?|same day|today|tonight)\b/i);
    });
  });

  describe("other modes keep the brand but not the customer promise", () => {
    it("provider signup", async () => {
      const user = userEvent.setup();
      render(<AuthFlow onComplete={() => {}} />);
      await user.click(screen.getByRole("button", { name: /are you a service provider/i }));

      expect(
        screen.getByRole("heading", { name: /join as a service provider/i }),
      ).toBeInTheDocument();
      expectBrand();
      expectNoPromise();
    });

    it("team invite", () => {
      render(<AuthFlow onComplete={() => {}} invite />);

      expect(
        screen.getByRole("heading", { name: /sign in to join your team/i }),
      ).toBeInTheDocument();
      expectBrand();
      expectNoPromise();
    });

    it("invite-owner sign-in", async () => {
      await renderInviteOwnerSignIn();

      expectBrand();
      expectNoPromise();
    });
  });

  it("scrolls on a layer of its own, not on the flex column", () => {
    // FAILURE CAUGHT (SVC-537 device pass, F1): with the scroll container
    // also being the h-full flex column, the keyboard's 405px viewport made
    // flex-shrink squash Send OTP from 56px to 21px. jsdom has no layout, so
    // this pins the structure that prevents it: the column only has a min
    // height and grows; the layer around it scrolls.
    render(<AuthFlow onComplete={() => {}} />);

    const column = screen.getByRole("button", { name: /send otp/i }).parentElement!;
    expect(column).toHaveClass("flex", "flex-col", "min-h-full");
    expect(column).not.toHaveClass("h-full");
    expect(column).not.toHaveClass("overflow-y-auto");
    expect(column.parentElement).toHaveClass("overflow-y-auto");
  });

  describe("with the keyboard open", () => {
    it("drops the illustration and the promise, keeps the brand, the field and Send OTP", async () => {
      // FAILURE CAUGHT: the keyboard rule inverted, or the field and button
      // hidden along with the middle block, so nobody can sign in.
      keyboardOpen = true;
      const user = userEvent.setup();
      render(<AuthFlow onComplete={() => {}} />);

      expectNoPromise();
      expectBrand();
      // FAILURE CAUGHT (device pass, F2): at font scale 1.3 Send OTP ended
      // 10px under the keyboard until the top padding shrank and the empty
      // middle lost its py-6. jsdom has no layout, so pin both classes.
      expect(screen.getByTestId("login-column")).toHaveClass("pt-4");
      expect(screen.getByTestId("login-column")).not.toHaveClass("pt-12");
      expect(screen.getByTestId("login-middle")).not.toHaveClass("py-6");
      await user.type(screen.getByPlaceholderText("98765 43210"), "9876500001");
      expect(screen.getByRole("button", { name: /send otp/i })).toBeEnabled();
    });
  });
});
