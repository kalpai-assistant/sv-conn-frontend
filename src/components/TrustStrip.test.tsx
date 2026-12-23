/**
 * The persistent trust strip (SVC-387).
 *
 * The strip is the one place in the app where we make shippable claims about
 * KYC + refund + support hours. Three things it must not break: the default
 * must drop the un-backed "damage cover" claim, the compact variant has to
 * stay a 32px band on Home (ticket hard max), and a caller-supplied subset
 * must render as given without silent additions. The window.matchMedia
 * narrow-width collapse is behaviour we exercise elsewhere via the preview;
 * here we assert the stable visual contract.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

import { TrustStrip, trustClaims } from "@/components/TrustStrip";

// A phone 360 px wide: every `max-width` query at or above 360 px matches.
// The compact strip used to hide its icons under 400 px; this stub makes that
// switch fire if it ever comes back.
beforeAll(() => {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: /max-width:\s*(\d+)px/.test(query) && Number(RegExp.$1) >= 360,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("what it ships by default", () => {
  it("renders the three legitimately-backed claims", () => {
    render(<TrustStrip variant="full" />);

    expect(screen.getByText("Background-verified pros")).toBeInTheDocument();
    expect(screen.getByText("Full refund guarantee")).toBeInTheDocument();
    expect(screen.getByText("Support 10am–10pm")).toBeInTheDocument();
  });

  // FAILURE CAUGHT: Home's strip back on the long labels, which need about
  // 440 px on one line (Inter 500, 12 px at font scale 0.9) and so wrapped
  // to two or three lines on a 339 px phone.
  it("compact (Home) uses the short labels", () => {
    render(<TrustStrip variant="compact" />);

    expect(screen.getByText("Verified pros")).toBeInTheDocument();
    expect(screen.getByText("Refund guarantee")).toBeInTheDocument();
    expect(screen.getByText("Help 10am–10pm")).toBeInTheDocument();
    expect(screen.queryByText("Background-verified pros")).toBeNull();
  });

  // FAILURE CAUGHT: the short labels leaking into the service sheet, which
  // has the room for the full claims.
  it("full keeps the long labels", () => {
    render(<TrustStrip variant="full" />);

    expect(screen.queryByText("Verified pros")).toBeNull();
    expect(screen.queryByText("Help 10am–10pm")).toBeNull();
  });

  it("does NOT ship the ₹10,000 damage-cover claim", () => {
    // The ticket's hard rule: only claims we can back. We don't have an
    // insurance partner yet. If this fires, someone added the fourth claim
    // without the partnership in place — stop and check with product.
    render(<TrustStrip />);

    expect(screen.queryByText(/₹10,000 damage cover/)).not.toBeInTheDocument();
  });
});

describe("variants carry their layout contract", () => {
  it("compact variant is the 36px Home band", () => {
    // SVC-529 option A (Tushar): one 36 px line on Home. `min-h-9` is that
    // floor; changing it is a design change that needs sign-off.
    const { container } = render(<TrustStrip variant="compact" />);

    expect(container.firstChild).toHaveClass("min-h-9");
  });

  // FAILURE CAUGHT: the below-400 px text-only switch coming back, which hid
  // the icons on every phone narrower than 400 px, i.e. nearly all of them.
  it("compact shows all three icons on a 360 px phone", () => {
    const { container } = render(<TrustStrip variant="compact" />);

    const icons = container.querySelectorAll("svg");
    expect(icons).toHaveLength(3);
    for (const icon of icons) {
      expect(icon).toHaveClass("size-3.5", "text-primary");
      expect(icon).toHaveAttribute("aria-hidden", "true");
    }
  });

  it("full variant uses rounded-xl banner styling for detail + tracking surfaces (SVC-526)", () => {
    const { container } = render(<TrustStrip variant="full" />);

    expect(container.firstChild).toHaveClass("rounded-xl");
    expect(container.firstChild).toHaveClass("min-h-10");
  });
});

describe("caller-supplied claims", () => {
  it("renders exactly the subset passed in — no silent additions", () => {
    // The ticket is explicit that the strip rebalances for 2-4 claims.
    // A regression where the component merges caller claims with the
    // defaults would silently show stale copy on a surface the caller
    // meant to pare down.
    render(<TrustStrip variant="full" claims={trustClaims.slice(0, 2)} />);

    expect(screen.getByText("Background-verified pros")).toBeInTheDocument();
    expect(screen.getByText("Full refund guarantee")).toBeInTheDocument();
    expect(screen.queryByText("Support 10am–10pm")).not.toBeInTheDocument();
  });
});

describe("a word wider than its claim box wraps inside it (SVC-536)", () => {
  it("full: the icon sits above the label and long words break inside the box", () => {
    // FAILURE CAUGHT: the full strip losing its stacked, breakable claims. On a
    // 339 px phone at font scale 1.3, "Background-" is 95 px in a 91 px claim
    // box; side by side with its icon the claim overran both edges and its text
    // ran into the next claim's icon. jsdom has no layout: the device re-check
    // is the proof, this stops the classes from going away.
    render(<TrustStrip variant="full" />);

    for (const label of ["Background-verified pros", "Full refund guarantee"]) {
      const claim = screen.getByText(label).parentElement!;
      expect(claim).toHaveClass("flex-col", "hyphens-auto", "wrap-anywhere");
      // break-words sets the same property and comes later in the built CSS,
      // so beside wrap-anywhere it wins: on the device the claim then still
      // overran by 2 px each side at 1.3, as "Background" does not hyphenate
      // next to its hard hyphen.
      expect(claim).not.toHaveClass("break-words");
    }
  });

  it("compact: Home's single-row claims are left as they were", () => {
    // FAILURE CAUGHT: the full-variant fix leaking into the 32 px Home band,
    // where stacking an icon would break the height budget.
    render(<TrustStrip variant="compact" />);

    const claim = screen.getByText("Verified pros").parentElement!;
    expect(claim).not.toHaveClass("flex-col");
    expect(claim).not.toHaveClass("hyphens-auto");
    expect(claim).not.toHaveClass("wrap-anywhere");
  });
});

describe("claims fit the strip at the type scale (SVC-525)", () => {
  it("full: each claim may shrink and wrap instead of running off-screen", () => {
    // FAILURE CAUGHT: whitespace-nowrap / flex-none coming back on a claim.
    // On a 339 px phone at text-xs the three single-line claims measured
    // 413 px in a 305 px strip and the third ran past the screen edge.
    // jsdom has no layout, so the real proof is the device re-check; this
    // only stops the classes that caused it from returning.
    render(<TrustStrip variant="full" />);

    for (const label of ["Background-verified pros", "Full refund guarantee"]) {
      const claim = screen.getByText(label).parentElement!;
      expect(claim).toHaveClass("min-w-0", "flex-1", "text-center");
      expect(claim).not.toHaveClass("whitespace-nowrap");
      expect(claim).not.toHaveClass("flex-none");
    }
  });

  it("compact: a label never wraps; at large font a whole claim moves to a second row", () => {
    // FAILURE CAUGHT: SVC-529 option A asks for one-line labels. With
    // `min-w-0` beside `whitespace-nowrap` a claim could shrink below its
    // text, which then runs into the next claim; without the row's
    // `flex-wrap` the strip runs off-screen instead. Measured in Inter 500
    // 12 px: the short claims need about 354 px at font scale 1.0 (fits
    // 360 px) but about 440 px at 1.3, where the third claim takes a second
    // row rather than overlapping. The device is the real proof.
    const { container } = render(<TrustStrip variant="compact" />);

    expect(container.firstChild).toHaveClass("flex-wrap");
    for (const label of ["Verified pros", "Refund guarantee", "Help 10am–10pm"]) {
      const claim = screen.getByText(label).parentElement!;
      expect(claim).toHaveClass("whitespace-nowrap");
      expect(claim).not.toHaveClass("min-w-0");
    }
  });
});
