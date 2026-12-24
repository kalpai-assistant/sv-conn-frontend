/**
 * SVC-537 F6 — the sign-up draft kept across a visit to Terms / Privacy.
 *
 * /terms and /privacy are public routes, so the app gate unmounts AuthFlow
 * while they show. Without a draft, back returns to an empty field and a
 * provider sign-up silently resets to customer. A role is bound to a number
 * for life (SVC-253 Policy A), so a provider who read the terms and then
 * signed up "as customer" could never become a provider on that number.
 *
 * The draft is { phone, role } in sessionStorage, written only when a legal
 * link is tapped, read once on the next mount, and never touched by the
 * invite screens, whose number and role come from the invite.
 *
 * A remount here stands in for the round trip through /terms: the gate
 * unmounts AuthFlow and mounts a fresh one on the way back.
 */
import type { ReactNode, MouseEvent } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const apiFetch = vi.fn();
const login = vi.fn();
const navigate = vi.fn();
/** Called only once the caller's onClick has returned, as the real Link's
 *  own navigation runs after it: a throw in onClick means no navigation. */
const linkFollowed = vi.fn();

vi.mock("@/lib/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
  return {
    ...actual,
    API_BASE_URL: "/api/v1",
    apiFetch: (...args: unknown[]) => apiFetch(...args),
  };
});

// Link as a plain anchor that runs the caller's onClick, then records the
// navigation the real Link would make. It stays put: jsdom cannot navigate,
// and the remount below plays the round trip instead.
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => navigate,
  Link: ({
    to,
    children,
    onClick,
  }: {
    to: string;
    children: ReactNode;
    onClick?: (e: MouseEvent<HTMLAnchorElement>) => void;
  }) => (
    <a
      href={to}
      onClick={(e) => {
        e.preventDefault();
        onClick?.(e);
        linkFollowed(to);
      }}
    >
      {children}
    </a>
  ),
}));

vi.mock("@/lib/auth-context", () => ({
  useAuth: () => ({ login }),
}));

// Touches Capacitor globals that do not exist in jsdom.
vi.mock("@/lib/back-interceptor", () => ({
  pushBackInterceptor: () => () => {},
}));

import { AuthFlow } from "@/components/AuthFlow";

const KEY = "sc_login_draft_v1";
const PARTIAL = "98765";

const field = () => screen.getByLabelText("Mobile number");
const heading = () => screen.getByRole("heading", { level: 1 });

/** Unmount and mount a fresh AuthFlow: what the trip to /terms and back does. */
function comeBack(view: ReturnType<typeof render>, invite = false) {
  view.unmount();
  return render(<AuthFlow onComplete={() => {}} invite={invite} />);
}

describe("AuthFlow sign-up draft across Terms / Privacy (SVC-537 F6)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("T1: a provider who reads the Terms comes back as a provider, number kept", async () => {
    // FAILURE CAUGHT (device pass, F6): back from /terms reset the role to
    // customer, so a provider could sign up on the wrong role for life.
    const user = userEvent.setup();
    const view = render(<AuthFlow onComplete={() => {}} />);
    await user.click(screen.getByRole("button", { name: "I'm a service provider" }));
    await user.type(field(), PARTIAL);
    await user.click(screen.getByRole("link", { name: "Terms" }));

    comeBack(view);

    expect(heading()).toHaveTextContent("Join as a service provider");
    expect(field()).toHaveValue(PARTIAL);
    // Used at most once: gone as soon as it has been applied.
    await waitFor(() => expect(sessionStorage.getItem(KEY)).toBeNull());
    // The restored provider screen is the whole screen, not just a heading:
    // the terms line and SVC-252's way back are both still there.
    expect(screen.getByTestId("login-terms")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /switch to booking a service/i }));
    expect(heading()).toHaveTextContent("Enter your phone number");
  });

  it("T2: a customer who reads the Privacy Policy keeps the number", async () => {
    const user = userEvent.setup();
    const view = render(<AuthFlow onComplete={() => {}} />);
    await user.type(field(), PARTIAL);
    await user.click(screen.getByRole("link", { name: "Privacy Policy" }));

    comeBack(view);

    expect(heading()).toHaveTextContent("Enter your phone number");
    expect(field()).toHaveValue(PARTIAL);
  });

  it("T3: typing alone stores nothing", async () => {
    // FAILURE CAUGHT: the draft is written on every change, so a number
    // typed and abandoned stays on the device.
    const user = userEvent.setup();
    const view = render(<AuthFlow onComplete={() => {}} />);
    await user.click(screen.getByRole("button", { name: "I'm a service provider" }));
    await user.type(field(), PARTIAL);

    expect(sessionStorage.getItem(KEY)).toBeNull();
    comeBack(view);
    expect(heading()).toHaveTextContent("Enter your phone number");
    expect(field()).toHaveValue("");
  });

  it("T4: the invite screen ignores a draft and clears it", async () => {
    // FAILURE CAUGHT: a customer's draft overwrites an invite's own number
    // or role ("Join a team" → provider would lock the invitee out).
    sessionStorage.setItem(KEY, JSON.stringify({ phone: PARTIAL, role: "provider" }));

    render(<AuthFlow onComplete={() => {}} invite />);

    expect(heading()).toHaveTextContent("Sign in to join your team");
    expect(field()).toHaveValue("");
    await waitFor(() => expect(sessionStorage.getItem(KEY)).toBeNull());
  });

  it("T5: a successful sign-in leaves no draft behind", async () => {
    // FAILURE CAUGHT: a draft written in this mount (Terms tapped, then the
    // user stayed) survives sign-in and fills the next sign-in screen.
    apiFetch.mockImplementation((path: string) => {
      if (path === "/auth/send-otp") return Promise.resolve({});
      if (path === "/auth/verify-otp") {
        return Promise.resolve({ access_token: "a", refresh_token: "r", is_new_user: true });
      }
      return Promise.reject(new Error(`unexpected call: ${path}`));
    });
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: "u1", name: null, phone: null, email: null, role: "consumer" }),
    }) as unknown as typeof fetch;
    const user = userEvent.setup();
    render(<AuthFlow onComplete={() => {}} />);
    await user.type(field(), PARTIAL);
    await user.click(screen.getByRole("link", { name: "Terms" }));
    expect(sessionStorage.getItem(KEY)).not.toBeNull();

    await user.type(field(), "9876500001");
    await user.click(screen.getByRole("button", { name: /send otp/i }));
    await screen.findByText(/verify otp/i);
    await user.type(document.querySelector("input[autocomplete='one-time-code']")!, "123456");

    await waitFor(() => expect(login).toHaveBeenCalled());
    expect(sessionStorage.getItem(KEY)).toBeNull();
  });

  it("T6: blocked storage fails quietly", async () => {
    // FAILURE CAUGHT: private mode / a full quota throws out of the Terms
    // tap (the real Link then never navigates: the link is dead) or out of
    // the first render, and the login screen crashes.
    const blocked = () => {
      throw new DOMException("blocked", "SecurityError");
    };
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(blocked);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(blocked);
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(blocked);
    const user = userEvent.setup();

    const view = render(<AuthFlow onComplete={() => {}} />);
    await user.type(field(), PARTIAL);
    await user.click(screen.getByRole("link", { name: "Terms" }));
    expect(linkFollowed).toHaveBeenCalledWith("/terms");
    comeBack(view);

    expect(heading()).toHaveTextContent("Enter your phone number");
    expect(field()).toHaveValue("");
    await user.type(field(), PARTIAL);
    expect(field()).toHaveValue(PARTIAL);
  });

  it.each([
    ["not JSON", "{oops"],
    ["an admin role", JSON.stringify({ phone: PARTIAL, role: "admin" })],
    ["letters in the number", JSON.stringify({ phone: "12ab", role: "provider" })],
    ["an 11-digit number", JSON.stringify({ phone: "98765432101", role: "consumer" })],
  ])("T7: a draft with %s is ignored and cleared", async (_label, raw) => {
    // FAILURE CAUGHT: whatever is in storage is trusted, so a stale or
    // tampered value smuggles an admin role or junk into the sign-up.
    sessionStorage.setItem(KEY, raw);

    render(<AuthFlow onComplete={() => {}} />);

    expect(heading()).toHaveTextContent("Enter your phone number");
    expect(field()).toHaveValue("");
    await waitFor(() => expect(sessionStorage.getItem(KEY)).toBeNull());
  });
});
