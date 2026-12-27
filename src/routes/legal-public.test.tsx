/**
 * /terms, /privacy and /refund open without login (SVC-37 carve-out, locked
 * for SVC-537; /refund since SVC-554).
 *
 * The login screen's terms line links to both pages while the user is
 * signed out. If either route fell behind the auth gate, the link would show
 * the login screen again, and a sign-up would rest on a consent line whose
 * documents nobody can open. The Play / App Store and Razorpay reviewers hit
 * these pages anonymously too.
 *
 * Renders the real route tree and the real AppGate in `__root.tsx`; only the
 * session (signed out), the splash and the version check are stubbed.
 */
import type { ReactNode } from "react";
import { render, screen } from "@testing-library/react";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { beforeAll, describe, expect, it, vi } from "vitest";

const signedOut = {
  user: null,
  isAuthenticated: false,
  isNewUser: false,
  isRestoring: false,
  login: vi.fn(),
  logout: vi.fn(),
};

vi.mock("@/lib/auth-context", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth-context")>("@/lib/auth-context");
  return {
    ...actual,
    AuthProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
    useAuth: () => signedOut,
    useOptionalAuth: () => signedOut,
  };
});

// The ~2s launch animation and the app-version check are not under test.
vi.mock("@/components/SplashGate", () => ({
  SplashGate: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock("@/components/AppVersionGate", () => ({
  AppVersionGate: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

// Touches Capacitor globals that do not exist in jsdom.
vi.mock("@/lib/back-interceptor", () => ({
  pushBackInterceptor: () => () => {},
}));

import { routeTree } from "@/routeTree.gen";

// The first render imports the whole route tree (~7s on a loaded machine).
const SLOW = 30_000;
const WAIT = { timeout: 20_000 };

function renderAt(path: string) {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  render(<RouterProvider router={router} />);
}

describe("legal pages, signed out", () => {
  beforeAll(() => {
    // jsdom has no matchMedia; the root's system-theme hook reads it.
    window.matchMedia ??= ((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
  });

  it.each([
    ["/terms", "Terms & Conditions"],
    ["/privacy", "Privacy Policy"],
  ])(
    "%s renders the page, not the login screen",
    async (path, heading) => {
      // FAILURE CAUGHT: the route drops out of AppGate's public list, so the
      // terms line's link lands on AuthFlow instead of the document.
      renderAt(path);

      expect(
        await screen.findByRole("heading", { level: 1, name: heading }, WAIT),
      ).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /send otp/i })).not.toBeInTheDocument();
    },
    SLOW,
  );

  it(
    "/refund states the fee that is really charged, with the date it changed",
    async () => {
      // FAILURE CAUGHT: /refund falling behind the login (the cart links to it
      // and Razorpay reviews it), 1.1 going back to the "2 hours" rule the
      // backend never applied, or new wording under an old date.
      renderAt("/refund");

      await screen.findByRole("heading", { level: 1, name: /Refund & Cancellation/ }, WAIT);
      expect(
        screen.getByText(
          "After a professional has accepted, a cancellation fee of ₹49 applies to bookings paid online. It's deducted from the refund. Cash bookings have no cancellation fee.",
        ),
      ).toBeInTheDocument();
      expect(
        screen.getByText(
          "Customers may cancel free of charge until a service professional accepts the booking.",
        ),
      ).toBeInTheDocument();
      expect(screen.queryByText(/cancel.* 2 hours/i)).not.toBeInTheDocument();
      expect(screen.getByText("Last updated: 27 December 2026")).toBeInTheDocument();
    },
    SLOW,
  );

  it(
    "any other route shows the login screen (so the stubs above do gate)",
    async () => {
      // Without this control, a stub that let everything through would make
      // the two checks above pass for the wrong reason.
      renderAt("/bookings");

      expect(await screen.findByRole("button", { name: /send otp/i }, WAIT)).toBeInTheDocument();
    },
    SLOW,
  );
});
