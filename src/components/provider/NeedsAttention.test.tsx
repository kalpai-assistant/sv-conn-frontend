/**
 * SVC-538: SP Home's one "needs attention" block. Each case names the failure
 * it catches.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const reduceMotion = vi.fn<() => boolean | null>(() => false);

// Children straight through; the panel's transition is written to a data
// attribute so the reduced-motion case can read what framer-motion was given.
vi.mock("framer-motion", async () => {
  const React = await import("react");
  type P = React.HTMLAttributes<HTMLElement> & {
    initial?: unknown;
    animate?: unknown;
    exit?: unknown;
    transition?: { duration?: number };
  };
  return {
    AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
    motion: {
      div: ({ children, initial: _i, animate: _a, exit: _e, transition, ...rest }: P) => (
        <div {...rest} data-duration={String(transition?.duration)}>
          {children}
        </div>
      ),
    },
    useReducedMotion: () => reduceMotion(),
  };
});

import { NeedsAttention, type Nudge } from "./NeedsAttention";
import { FixedLanguage } from "@/i18n/LanguageProvider";

const push: Nudge = { id: "push", node: <button type="button">Fix push</button> };
const checklist: Nudge = { id: "checklist", node: <a href="/provider/onboarding">Finish KYC</a> };
const email: Nudge = { id: "email", node: <button type="button">Add email</button> };

function show(nudges: Nudge[]) {
  return render(
    <FixedLanguage lang="en">
      <NeedsAttention nudges={nudges} />
    </FixedLanguage>,
  );
}

beforeEach(() => reduceMotion.mockReturnValue(false));

describe("NeedsAttention (SVC-538)", () => {
  // FAILURE CAUGHT: an all-done SP gets an empty bordered box or "0 things
  // need attention" under their earnings.
  it("renders nothing when no nudge is active", () => {
    const { container } = show([]);
    expect(container).toBeEmptyDOMElement();
  });

  // FAILURE CAUGHT: the only nudge hidden behind a "1 thing needs attention"
  // row, costing a tap to reach its one action.
  it("shows a single nudge as itself, with no row", () => {
    show([email]);
    expect(screen.getByRole("button", { name: "Add email" })).toBeInTheDocument();
    expect(screen.queryByText(/need attention|needs attention/)).toBeNull();
  });

  // FAILURE CAUGHT: two or more nudges stack as separate cards again, or the
  // row opens by default (it must be collapsed every time Home mounts).
  it("collapses 2+ nudges into one closed row naming the count", () => {
    show([push, email]);
    const row = screen.getByRole("button", { name: "2 things need attention" });
    expect(row).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("button", { name: "Fix push" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Add email" })).toBeNull();
  });

  // FAILURE CAUGHT: the expanded list shows titles but drops each nudge's own
  // action, or keeps them out of priority order.
  it("expands in place to every nudge with its own action, in the given order", async () => {
    show([push, checklist, email]);
    const row = screen.getByRole("button", { name: "3 things need attention" });
    await userEvent.click(row);
    expect(row).toHaveAttribute("aria-expanded", "true");
    const actions = [
      screen.getByRole("button", { name: "Fix push" }),
      screen.getByRole("link", { name: "Finish KYC" }),
      screen.getByRole("button", { name: "Add email" }),
    ];
    expect(
      actions[0].compareDocumentPosition(actions[1]) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      actions[1].compareDocumentPosition(actions[2]) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    await userEvent.click(row);
    expect(screen.queryByRole("button", { name: "Fix push" })).toBeNull();
  });

  // FAILURE CAUGHT: a 200 ms height animation for an SP who asked the OS for
  // reduced motion.
  it.each([
    [true, "0"],
    [false, "0.2"],
  ])("reduced motion %s → expand duration %s", async (reduced, duration) => {
    reduceMotion.mockReturnValue(reduced);
    show([push, email]);
    const row = screen.getByRole("button", { name: "2 things need attention" });
    await userEvent.click(row);
    const panel = document.getElementById(row.getAttribute("aria-controls") ?? "");
    expect(panel).toHaveAttribute("data-duration", duration);
  });

  // FAILURE CAUGHT: the row built as a div with onClick (no keyboard, no
  // aria-expanded), or shrunk below the 44 px touch target.
  it("is a real button with a 44 px minimum height", () => {
    show([push, email]);
    const row = screen.getByRole("button", { name: "2 things need attention" });
    expect(row.tagName).toBe("BUTTON");
    expect(row).toHaveClass("min-h-11");
  });
});
