/**
 * SVC-508 item 10 · the status card that replaces SVC-491's toggle CTA.
 *
 * Upsert against the deleted OnlineToggleCta.test.tsx:
 * - KEEP (moved here): disabled until verified, haptic on the gesture, the
 *   intended next state is sent, disabled while a write is in flight.
 * - DELETE: "exposes aria-pressed". The button is now a plain action by
 *   design; the state lives in a role="status" line instead.
 * - ADD: the label is the action, Go offline asks first, Stay online changes
 *   nothing, the status line is announced.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const hapticImpactMedium = vi.fn();
vi.mock("@/lib/haptics", () => ({ hapticImpactMedium: () => hapticImpactMedium() }));

import type { WorkStatus } from "@/hooks/useWorkStatus";
import { WorkStatusCard } from "./WorkStatusCard";

function status(over: Partial<WorkStatus> = {}): WorkStatus {
  return {
    isOnline: false,
    loaded: true,
    pending: null,
    canGoOnline: true,
    canGoOffline: true,
    setOnline: vi.fn(() => Promise.resolve(true)),
    ...over,
  };
}

beforeEach(() => hapticImpactMedium.mockReset());

describe("WorkStatusCard", () => {
  // Catches: the SVC-491 confusion coming back, a button that shows the state
  // ("Offline") and so reads as "tap to go offline".
  it("labels the button with the action, not the state", () => {
    const { rerender } = render(<WorkStatusCard status={status()} />);
    expect(screen.getByRole("button", { name: "Go online" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("You're offline");
    expect(screen.queryByRole("button", { name: /offline/i })).toBeNull();

    rerender(<WorkStatusCard status={status({ isOnline: true })} />);
    expect(screen.getByRole("button", { name: "Go offline" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("You're online");
    expect(screen.queryByRole("button", { name: "Go online" })).toBeNull();
  });

  // Catches: the tap sending the current value instead of the intended one,
  // or the through-pocket haptic going missing.
  it("Go online sends true, with a haptic", async () => {
    const s = status();
    render(<WorkStatusCard status={s} />);

    await userEvent.click(screen.getByRole("button", { name: "Go online" }));

    expect(s.setOnline).toHaveBeenCalledWith(true);
    expect(hapticImpactMedium).toHaveBeenCalledTimes(1);
  });

  // Catches: at large text sizes the Hindi and Marathi status running into the
  // button, because the row can't wrap or the text may shrink below its longest
  // word (min-w-0). jsdom has no layout, so this only pins the classes.
  it("lets the button drop below the status when the text needs the room", () => {
    render(<WorkStatusCard status={status({ isOnline: true })} />);
    const text = screen.getByRole("status");
    expect(text.parentElement).toHaveClass("flex-wrap");
    expect(text).toHaveClass("grow", "basis-28");
    expect(text).not.toHaveClass("min-w-0");
    expect(screen.getByRole("button", { name: "Go offline" })).toHaveClass("ml-auto");
  });

  // Catches: one stray tap silently stopping paid work. Going offline must
  // ask, and "Stay online" must change nothing.
  it("Go offline asks first, and Stay online changes nothing", async () => {
    const s = status({ isOnline: true });
    render(<WorkStatusCard status={s} />);

    await userEvent.click(screen.getByRole("button", { name: "Go offline" }));
    expect(s.setOnline).not.toHaveBeenCalled();
    expect(screen.getByRole("alertdialog")).toHaveTextContent("Stop getting job requests?");

    await userEvent.click(screen.getByRole("button", { name: "Stay online" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(s.setOnline).not.toHaveBeenCalled();
    expect(hapticImpactMedium).not.toHaveBeenCalled();
  });

  // Catches: the confirm's own "Go offline" not wired, or sending true.
  it("confirming Go offline sends false once", async () => {
    const s = status({ isOnline: true });
    render(<WorkStatusCard status={s} />);

    await userEvent.click(screen.getByRole("button", { name: "Go offline" }));
    const dialog = screen.getByRole("alertdialog");
    await userEvent.click(
      Array.from(dialog.querySelectorAll("button")).find((b) => b.textContent === "Go offline")!,
    );

    expect(s.setOnline).toHaveBeenCalledTimes(1);
    expect(s.setOnline).toHaveBeenCalledWith(false);
  });

  // Catches: a pressable "Go online" for an unverified SP, which the
  // broadcast would never honour.
  it("is disabled when going online isn't allowed", () => {
    render(<WorkStatusCard status={status({ canGoOnline: false })} hint="Verify first." />);
    expect(screen.getByRole("button", { name: "Go online" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("Verify first.");
  });

  // Catches: a double tap enqueueing two writes, or a pending state that
  // doesn't say what is happening.
  it.each([
    [false, true, "Going online…"],
    [true, false, "Going offline…"],
  ])(
    "while a write is in flight (online=%s → %s) the button says %j and is disabled",
    (isOnline, pending, label) => {
      render(<WorkStatusCard status={status({ isOnline, pending })} />);
      expect(screen.getByRole("button", { name: label })).toBeDisabled();
    },
  );
});
