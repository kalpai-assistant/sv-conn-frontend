/**
 * SVC-531: the quick-add control's tap areas, and the behaviour the restyle
 * must not move.
 *
 * jsdom has no layout, so the size tests read class names: a 36 px box
 * (`h-9`, plus `w-9` where the button is square) and a 4 px `::after` pad
 * on every side (`after:-inset-1`), which together make 44×44. The real
 * proof is the device pass, which measures the boxes over CDP.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const updateQuantity = vi.fn();
const openProSelection = vi.fn();
const cartItems = vi.hoisted(() => ({
  current: [] as Array<{ serviceId: string; quantity: number }>,
}));

// A priced tile: ADD shows (SVC-536 hides it only on an unbookable tile).
vi.mock("@/hooks/useTileState", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/hooks/useTileState")>()),
  useTileState: () => ({ point: null, state: { kind: "price", amount: 499 }, row: undefined }),
}));
vi.mock("@/lib/cart-context", () => ({
  useCart: () => ({ items: cartItems.current, add: vi.fn(), updateQuantity }),
}));
vi.mock("@/lib/pro-selection-context", () => ({
  useProSelection: () => ({ openProSelection }),
}));

import { QuickAddButton } from "@/components/service/QuickAddButton";

const service = {
  id: "svc-a",
  name: "Deep clean",
  variants: [{ id: "v1", label: "Studio", price: 499, duration: "45 min" }],
} as Parameters<typeof QuickAddButton>[0]["service"];

const classes = (el: Element) => el.className.split(/\s+/);

/** A 36 px tall box padded by 4 px a side: a 44 px tall hit area. */
function expectPaddedTo44(el: Element) {
  const c = classes(el);
  expect(c).toContain("h-9");
  expect(c).toContain("relative");
  expect(c).toContain("after:absolute");
  expect(c).toContain("after:-inset-1");
  expect(c).toContain("after:content-['']");
}

beforeEach(() => {
  cartItems.current = [];
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("QuickAddButton tap areas (SVC-531)", () => {
  /** FAILURE CAUGHT: a restyle drops the pad and the ADD tap target goes back
   *  to the 32 px the audit flagged (D4 / S2 / G5). */
  it.each([
    ["full", false],
    ["compact", true],
  ])("ADD (%s) is a 36 px box padded to 44 px", (_label, compact) => {
    render(<QuickAddButton service={service} compact={compact} />);
    const add = screen.getByRole("button", { name: /add deep clean/i });
    expectPaddedTo44(add);
    // Compact stays a square icon button; full keeps its "ADD" label and a
    // 72 px minimum width.
    expect(classes(add)).toContain(compact ? "w-9" : "min-w-[72px]");
  });

  /** FAILURE CAUGHT: the −/+ halves shrink back under 44 px, or the stepper
   *  wrapper gets overflow-hidden and clips their ::after pads, so the box
   *  still looks 36 px but the extra 4 px a side never take a tap. */
  it.each([
    ["full", false],
    ["compact", true],
  ])("− and + (%s) are 36 px squares padded to 44 px, never clipped", (_label, compact) => {
    cartItems.current = [{ serviceId: service.id, quantity: 2 }];
    render(<QuickAddButton service={service} compact={compact} />);
    const minus = screen.getByRole("button", { name: /decrease/i });
    const plus = screen.getByRole("button", { name: /increase/i });
    for (const btn of [minus, plus]) {
      expectPaddedTo44(btn);
      expect(classes(btn)).toContain("w-9");
    }
    const stepper = minus.parentElement!;
    expect(classes(stepper)).toContain("h-9");
    expect(classes(stepper)).not.toContain("overflow-hidden");
  });

  /** FAILURE CAUGHT: the fixed stepper width is swapped for a content width,
   *  so the card jitters when the quantity goes from 9 to 10. */
  it.each([
    ["full", false, "w-28"],
    ["compact", true, "w-24"],
  ])("the %s stepper keeps one fixed width at qty 1 and qty 10", (_label, compact, width) => {
    for (const quantity of [1, 10]) {
      cartItems.current = [{ serviceId: service.id, quantity }];
      const { unmount } = render(<QuickAddButton service={service} compact={compact} />);
      const stepper = screen.getByRole("button", { name: /increase/i }).parentElement!;
      expect(classes(stepper)).toContain(width);
      unmount();
    }
  });

  /** FAILURE CAUGHT: press feedback hand-written as `active:scale-*` with no
   *  reduced-motion override, so it animates for users who asked it not to.
   *  `pressable` (styles.css) drops scale and transition under
   *  prefers-reduced-motion; jsdom can't evaluate that media query, so the
   *  device pass checks the rest. */
  it("every button uses pressable, with no raw active:scale", () => {
    const { unmount } = render(<QuickAddButton service={service} />);
    const buttons = [screen.getByRole("button", { name: /add deep clean/i })];
    unmount();
    cartItems.current = [{ serviceId: service.id, quantity: 2 }];
    render(<QuickAddButton service={service} />);
    buttons.push(
      screen.getByRole("button", { name: /decrease/i }),
      screen.getByRole("button", { name: /increase/i }),
    );
    for (const btn of buttons) {
      expect(classes(btn)).toContain("pressable");
      expect(btn.className).not.toMatch(/active:scale/);
    }
  });
});

describe("QuickAddButton behaviour the restyle keeps (SVC-531)", () => {
  /** FAILURE CAUGHT: someone adds a min-qty clamp, and − at 1 can no longer
   *  take the line out of the cart. */
  it("− at qty 1 is 'Remove' and takes the line out (no min-qty rule)", async () => {
    cartItems.current = [{ serviceId: service.id, quantity: 1 }];
    render(<QuickAddButton service={service} />);
    await userEvent.click(screen.getByRole("button", { name: /remove deep clean from cart/i }));
    expect(updateQuantity).toHaveBeenCalledExactlyOnceWith(service.id, 0);
    expect(openProSelection).not.toHaveBeenCalled();
  });

  /** FAILURE CAUGHT: the no-variants early return is lost, and an ADD shows
   *  that looks like it works but can't add anything. */
  it("renders nothing for a service with no variants", () => {
    const { container } = render(<QuickAddButton service={{ ...service, variants: [] }} compact />);
    expect(container).toBeEmptyDOMElement();
  });
});
