/**
 * SVC-537 — the branded phone step, "Refined" design (Tushar's review, 12-23).
 *
 * Login is the first screen anyone sees. What these tests lock:
 *
 * - a brand panel at the top in every mode: logo and "EazyServ";
 * - the customer promise ("Verified pros · Upfront prices") as one pill, on a
 *   plain customer sign-in only: a price promise is not for a provider
 *   joining, a team invitee, or an owner signing in;
 * - no illustration and no second promise line (the review: the empty-state
 *   tile read as a placeholder, and two bold headings competed);
 * - one centred column: heading, field, Send OTP, other ways in;
 * - Send OTP solid blue in both states (Tushar, 12-23): never faded by
 *   opacity, which washed it out in light and went muddy in dark;
 * - with the keyboard open the panel collapses to one row and the heading,
 *   field and Send OTP stay;
 * - a terms line under Send OTP on the two sign-UP screens (customer,
 *   provider), not on the invite screens, where people sign in.
 *
 * jsdom has no layout, so the layout points are pinned by class; the device
 * pass measures the real thing.
 */
import type { ReactNode } from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api";

const apiFetch = vi.fn();
const navigate = vi.fn();
let keyboardOpen = false;

vi.mock("@/lib/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
  return {
    ...actual,
    API_BASE_URL: "/api/v1",
    apiFetch: (...args: unknown[]) => apiFetch(...args),
  };
});

// Link renders a plain anchor so the hrefs can be read; the real one needs
// a RouterProvider.
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => navigate,
  Link: ({ to, children, className }: { to: string; children: ReactNode; className?: string }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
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

const PROMISE = "Verified pros · Upfront prices";
const OLD_SUBTITLE = "Book trusted home services near you";

const logo = () => document.querySelector<HTMLImageElement>('img[src="/logo-mark.png"]');
const panel = () => screen.getByTestId("login-brand-panel");
const pill = () => screen.queryByTestId("login-promise");
const sendOtp = () => screen.getByRole("button", { name: /send otp/i });
const field = () => screen.getByLabelText("Mobile number");

/** Called by every mode's test, keyboard open included. */
function expectBrand() {
  expect(within(panel()).getByText("EazyServ")).toBeInTheDocument();
  expect(panel().contains(logo())).toBe(true);
  // FAILURE CAUGHT: the ring is dropped for the shadow alone. logo-mark.png
  // is an opaque navy square at 1.16:1 on the dark background, and a shadow
  // barely shows on dark, so the logo would disappear in dark mode.
  expect(logo()).toHaveClass("ring-1", "ring-primary");
}

function expectNoPill() {
  expect(pill()).not.toBeInTheDocument();
  expect(screen.queryByText(PROMISE)).not.toBeInTheDocument();
}

/** Walks a full send + verify: slow on a loaded machine (5s+ seen locally). */
const OWNER_FLOW_TIMEOUT = 15_000;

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
  await user.click(sendOtp());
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

  describe("brand panel", () => {
    it("is a tinted full-width panel with the large logo and the name", () => {
      // FAILURE CAUGHT: the panel loses its tint or its rounded bottom, or the
      // logo shrinks back to the 48px tile the review rejected.
      render(<AuthFlow onComplete={() => {}} />);

      expectBrand();
      expect(panel()).toHaveClass("bg-primary/10", "rounded-b-2xl", "flex-col", "items-center");
      expect(panel()).toHaveClass("pt-18", "pb-8");
      expect(logo()).toHaveClass("size-18", "rounded-2xl", "shadow-sm");
      // alt="": the name sits beside it, so a screen reader would otherwise
      // announce the brand twice.
      expect(logo()).toHaveAttribute("alt", "");
      expect(within(panel()).getByText("EazyServ")).toHaveClass("text-2xl", "font-bold");
    });

    it("shows the promise as one pill with a hidden shield icon, in customer mode", () => {
      render(<AuthFlow onComplete={() => {}} />);

      const p = pill()!;
      expect(panel().contains(p)).toBe(true);
      expect(p).toHaveTextContent(PROMISE);
      expect(p).toHaveClass("rounded-full", "bg-primary", "text-primary-foreground", "text-xs");
      const icon = p.querySelector("svg")!;
      expect(icon).toHaveAttribute("aria-hidden", "true");
      expect(icon).toHaveClass("text-primary-foreground");
    });

    it("promises no city and no time", () => {
      // FAILURE CAUGHT: the copy drifts back to the ticket's "in Pune" (the
      // app will expand) or picks up a time promise Vipul ruled out.
      render(<AuthFlow onComplete={() => {}} />);

      const promise = pill()!.textContent!;
      expect(promise).not.toMatch(/\b(pune|bangalore|bengaluru|mumbai)\b/i);
      expect(promise).not.toMatch(/\b(minutes?|mins?|hours?|same day|today|tonight)\b/i);
    });

    it("has no illustration and no second promise line", () => {
      // FAILURE CAUGHT: the empty-state tile (viewBox 0 0 100 100; lucide
      // icons are 24x24) or the subtitle comes back.
      render(<AuthFlow onComplete={() => {}} />);

      expect(screen.queryByTestId("login-illustration")).not.toBeInTheDocument();
      expect(screen.queryByText(OLD_SUBTITLE)).not.toBeInTheDocument();
      expect(document.querySelectorAll("svg[viewBox='0 0 100 100']")).toHaveLength(0);
    });
  });

  describe("other modes keep the brand but not the pill", () => {
    it("provider signup", async () => {
      const user = userEvent.setup();
      render(<AuthFlow onComplete={() => {}} />);
      await user.click(screen.getByRole("button", { name: /i'm a service provider/i }));

      expect(
        screen.getByRole("heading", { name: /join as a service provider/i }),
      ).toBeInTheDocument();
      expectBrand();
      expectNoPill();
    });

    it("team invite", () => {
      render(<AuthFlow onComplete={() => {}} invite />);

      expect(
        screen.getByRole("heading", { name: /sign in to join your team/i }),
      ).toBeInTheDocument();
      expectBrand();
      expectNoPill();
    });

    it(
      "invite-owner sign-in, with the number still read-only",
      async () => {
        await renderInviteOwnerSignIn();

        expectBrand();
        expectNoPill();
        expect(field()).toHaveAttribute("readonly");
      },
      OWNER_FLOW_TIMEOUT,
    );
  });

  describe("form", () => {
    it("is one centred column under the panel", () => {
      // FAILURE CAUGHT: the review's mixed alignment (brand left, promise
      // centred, form left) comes back, or the heading is bold-large again
      // and competes with the brand.
      render(<AuthFlow onComplete={() => {}} />);

      const form = screen.getByTestId("login-form");
      expect(form).toHaveClass("items-center", "text-center", "px-6", "pt-8");
      const heading = screen.getByRole("heading", { name: /enter your phone number/i });
      expect(form.contains(heading)).toBe(true);
      expect(heading).toHaveClass("text-xl", "font-semibold");
      expect(heading).not.toHaveClass("text-2xl");
    });

    it("has a labelled numeric phone field: icon, +91, divider, input", async () => {
      // FAILURE CAUGHT: the field loses its label (screen readers announce a
      // bare "edit text"), the numeric keypad, the autofill hint, autofocus,
      // or the digit filter.
      const user = userEvent.setup();
      render(<AuthFlow onComplete={() => {}} />);

      const input = field();
      expect(input).toHaveAttribute("inputmode", "numeric");
      expect(input).toHaveAttribute("autocomplete", "tel-national");
      expect(input).toHaveAttribute("placeholder", "98765 43210");
      expect(input).toHaveClass("text-xl");
      expect(document.activeElement).toBe(input);
      await user.type(input, "98a76-5 00001x2");
      expect(input).toHaveValue("9876500001");

      const box = input.parentElement!;
      expect(box).toHaveClass("h-14", "rounded-2xl", "border", "bg-card", "px-4", "gap-3");
      expect(within(box).getByText("+91")).toHaveClass("text-base", "font-medium");
      expect(within(box).getByTestId("phone-divider")).toHaveClass("h-6", "w-px", "bg-border");
    });

    it("Send OTP stays solid blue while disabled", async () => {
      // FAILURE CAUGHT: `disabled:opacity-50` comes back (washed out in
      // light, muddy in dark: Tushar's review, point 4), or a grey disabled
      // fill replaces the blue Tushar asked to keep.
      const user = userEvent.setup();
      render(<AuthFlow onComplete={() => {}} />);

      const button = sendOtp();
      expect(button).toBeDisabled();
      expect(button).toHaveClass(
        "h-14",
        "rounded-2xl",
        "mt-4",
        "bg-primary",
        "text-primary-foreground",
      );
      expect(button.className).not.toMatch(/disabled:(opacity|bg-|text-)/);
      await user.type(field(), "9876500001");
      expect(button).toBeEnabled();
    });
  });

  describe("other ways in", () => {
    it("customer mode: a 'Not booking a service?' divider, then two plain links", async () => {
      // FAILURE CAUGHT: the links lose their 44px tap target, or slip back
      // to underlined muted text, or the invite link stops going to /invite.
      const user = userEvent.setup();
      render(<AuthFlow onComplete={() => {}} />);

      const label = screen.getByText("Not booking a service?");
      expect(label).toHaveClass("text-xs", "text-muted-foreground");
      const provider = screen.getByRole("button", { name: "I'm a service provider" });
      const invite = screen.getByRole("button", { name: "I have a team invite code" });
      for (const link of [provider, invite]) {
        expect(link).toHaveClass("min-h-11", "text-sm", "font-medium", "text-foreground");
        expect(link.className).not.toMatch(/underline/);
      }
      await user.click(invite);
      expect(navigate).toHaveBeenCalledWith({ to: "/invite" });
    });

    it("provider signup keeps 'Signing up as a provider' and the way back, centred", async () => {
      const user = userEvent.setup();
      render(<AuthFlow onComplete={() => {}} />);
      await user.click(screen.getByRole("button", { name: /i'm a service provider/i }));

      expect(screen.queryByText("Not booking a service?")).not.toBeInTheDocument();
      const back = screen.getByRole("button", { name: /switch to booking a service/i });
      expect(back).toHaveClass("min-h-11");
      expect(back.parentElement).toHaveClass("items-center");
      expect(back.parentElement).toHaveTextContent("Signing up as a provider");
    });

    it(
      "invite-owner sign-in keeps its way back, restyled",
      async () => {
        await renderInviteOwnerSignIn();

        const back = screen.getByRole("button", { name: /back to joining a team/i });
        expect(back).toHaveClass("min-h-11", "text-sm", "font-medium", "text-foreground");
      },
      OWNER_FLOW_TIMEOUT,
    );
  });

  describe("terms line", () => {
    const termsLine = () => screen.queryByTestId("login-terms");

    function expectTermsLine() {
      // FAILURE CAUGHT: a link points somewhere else (a 404 at sign-up), or
      // loses its 44px tap target, or the line moves above Send OTP.
      const line = termsLine()!;
      expect(line).toHaveTextContent("By continuing, you agree to our Terms and Privacy Policy");
      expect(line).toHaveClass("text-xs", "text-muted-foreground", "text-center", "mt-3");
      const terms = within(line).getByRole("link", { name: "Terms" });
      const privacy = within(line).getByRole("link", { name: "Privacy Policy" });
      expect(terms).toHaveAttribute("href", "/terms");
      expect(privacy).toHaveAttribute("href", "/privacy");
      for (const link of [terms, privacy]) {
        // Device pass (F5): an inline link's box is its font's content height
        // (~13px at text-xs), not the 16px line, so pt-2.5/pb-4.5 gave 41px.
        // 12 + 13 + 20 = 45px; 12px up still clears Send OTP. nowrap (F4):
        // at 339px the line wraps, and "Privacy Policy" split across it.
        expect(link).toHaveClass("underline", "pt-3", "pb-5", "whitespace-nowrap");
      }
      expect(
        sendOtp().compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    }

    it("shows under Send OTP on a customer sign-up", () => {
      render(<AuthFlow onComplete={() => {}} />);
      expectTermsLine();
    });

    it("shows on a provider sign-up", async () => {
      const user = userEvent.setup();
      render(<AuthFlow onComplete={() => {}} />);
      await user.click(screen.getByRole("button", { name: /i'm a service provider/i }));
      expectTermsLine();
    });

    it(
      "is absent on the invite screens, where people sign in",
      async () => {
        // FAILURE CAUGHT: the sign-up consent line shows to an invitee or an
        // owner signing in to an account that already agreed.
        const invite = render(<AuthFlow onComplete={() => {}} invite />);
        expect(termsLine()).not.toBeInTheDocument();
        invite.unmount();

        await renderInviteOwnerSignIn();
        expect(termsLine()).not.toBeInTheDocument();
      },
      OWNER_FLOW_TIMEOUT,
    );
  });

  describe("layout", () => {
    it("stacks from the top on a layer of its own, with no flex-1 spacer", () => {
      // FAILURE CAUGHT (device pass, F1): with the scroll container also
      // being the h-full flex column, the keyboard's 405px viewport made
      // flex-shrink squash Send OTP from 56px to 21px. The column only has a
      // min height; the layer around it scrolls. And no spacer pushes the
      // form down (Tushar's review, point 5).
      render(<AuthFlow onComplete={() => {}} />);

      const column = screen.getByTestId("login-column");
      expect(column).toHaveClass("flex", "flex-col", "min-h-full");
      expect(column).not.toHaveClass("h-full");
      expect(column).not.toHaveClass("overflow-y-auto");
      expect(column.parentElement).toHaveClass("overflow-y-auto");
      for (const child of Array.from(column.children)) {
        expect(child).not.toHaveClass("flex-1");
      }
      expect(screen.queryByTestId("login-middle")).not.toBeInTheDocument();
    });
  });

  describe("with the keyboard open", () => {
    it("collapses the panel to one row; heading, field and Send OTP stay", async () => {
      // FAILURE CAUGHT: the panel keeps its 72px top and the pill while the
      // keyboard leaves ~405px, pushing Send OTP under the keyboard; or the
      // form is hidden along with the pill, so nobody can sign in.
      keyboardOpen = true;
      const user = userEvent.setup();
      render(<AuthFlow onComplete={() => {}} />);

      expectBrand();
      expectNoPill();
      expect(panel()).toHaveClass("flex-row", "justify-center");
      expect(panel()).not.toHaveClass("pt-18");
      expect(logo()).toHaveClass("size-10");
      expect(logo()).not.toHaveClass("size-18");
      expect(within(panel()).getByText("EazyServ")).toHaveClass("text-xl");
      expect(screen.getByRole("heading", { name: /enter your phone number/i })).toBeInTheDocument();
      await user.type(field(), "9876500001");
      expect(sendOtp()).toBeEnabled();
    });

    /**
     * Fakes the layout jsdom lacks: a 405px scroll layer at the top of the
     * viewport, already scrolled by `scrolled`, with Send OTP's bottom edge
     * `sendBottom` px down the viewport.
     */
    function fakeLayout(scrolled: number, sendBottom: number) {
      const layer = screen.getByTestId("login-column").parentElement!;
      Object.defineProperty(layer, "clientHeight", { configurable: true, value: 405 });
      layer.scrollTop = scrolled;
      layer.getBoundingClientRect = () => ({ top: 0, bottom: 405 }) as DOMRect;
      sendOtp().getBoundingClientRect = () =>
        ({ top: sendBottom - 56, bottom: sendBottom }) as DOMRect;
      return layer;
    }

    it("scrolls back up so the heading shows when everything fits", async () => {
      // FAILURE CAUGHT (device pass, F7): Android scrolls the focused field
      // into view while the panel is still tall; the panel then collapses and
      // the scroll stays, cutting the heading in half at font 1.3 (scrolled
      // 138px though Send OTP would end at 385 in 405px from the top).
      const view = render(<AuthFlow onComplete={() => {}} />);
      const layer = fakeLayout(138, 247);

      keyboardOpen = true;
      view.rerender(<AuthFlow onComplete={() => {}} />);

      await waitFor(() => expect(layer.scrollTop).toBe(0));
    });

    it("scrolls only as far as keeps Send OTP above the keyboard", async () => {
      // FAILURE CAUGHT: the fix overshoots to the top every time, so on a
      // screen where things don't fit Send OTP ends up under the keyboard.
      const view = render(<AuthFlow onComplete={() => {}} />);
      const layer = fakeLayout(0, 500);

      keyboardOpen = true;
      view.rerender(<AuthFlow onComplete={() => {}} />);

      // 500 + 8px breathing room - 405 = 103.
      await waitFor(() => expect(layer.scrollTop).toBe(103));
    });
  });
});
