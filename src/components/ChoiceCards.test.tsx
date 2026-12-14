/**
 * ChoiceCards, the shared form choice (SVC-526 F1): cart payment, payout method.
 *
 * FAILURE CAUGHT:
 * - the selected card's 2 px primary border or its dot drops under 3:1 against
 *   the card, so the choice made isn't visible (the old payout segment
 *   measured 1.1–1.2:1 on device, SVC-526 C3);
 * - the empty circle of an unselected card moves to border / input, which
 *   measure 1.27:1 against the card: the radio itself vanishes. It uses
 *   muted-foreground (6.00:1 light, 6.48:1 dark);
 * - label or caption under 4.5:1;
 * - radio semantics lost, or the choice not following a click;
 * - the card resizing between states (1 px unselected, 2 px selected shifts
 *   everything below it by a pixel on every tap).
 *
 * Contrast is measured on the tokens the rendered classes name, both themes.
 */
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

import { ChoiceCards } from "@/components/ChoiceCards";
import { appThemes, contrast } from "@/test/contrast";

function Harness() {
  const [value, setValue] = useState<"online" | "cash">("online");
  return (
    <ChoiceCards
      value={value}
      onValueChange={setValue}
      label="Payment method"
      options={[
        { value: "online", label: "Pay online", caption: "Pay now in the app" },
        { value: "cash", label: "Cash after service", caption: "Pay the professional" },
      ]}
    />
  );
}

const card = (name: RegExp) => screen.getByRole("radio", { name });
const classes = (el: Element) => (el.getAttribute("class") ?? "").split(/\s+/);

/**
 * The colour token named by a `<variant><prefix>-<token>` class in `cls`:
 * the first whose token is a theme colour, so `text-sm` is skipped for
 * `text-foreground`, and `border-2` for `border-muted-foreground`.
 */
function token(cls: string[], prefix: string, variant = ""): string {
  const colours = appThemes().light;
  const hit = cls
    .filter((c) => c.startsWith(`${variant}${prefix}-`))
    .map((c) => c.slice(`${variant}${prefix}-`.length))
    .find((t) => colours.has(t));
  if (!hit) throw new Error(`no ${variant}${prefix}-<colour> in ${cls.join(" ")}`);
  return hit;
}

describe("ChoiceCards", () => {
  it("is a named radio group whose checked card follows a click", () => {
    render(<Harness />);

    expect(screen.getByRole("radiogroup", { name: "Payment method" })).toBeInTheDocument();
    expect(card(/pay online/i)).toHaveAttribute("aria-checked", "true");
    expect(card(/cash after service/i)).toHaveAttribute("aria-checked", "false");

    fireEvent.click(card(/cash after service/i));

    expect(card(/cash after service/i)).toHaveAttribute("aria-checked", "true");
    expect(card(/pay online/i)).toHaveAttribute("aria-checked", "false");
  });

  it("shows the dot only in the selected card", () => {
    render(<Harness />);
    // Radix mounts the Indicator only while its item is checked.
    const dots = (name: RegExp) => card(name).querySelectorAll("span[data-state]");
    expect(dots(/pay online/i)).toHaveLength(1);
    expect(dots(/cash after service/i)).toHaveLength(0);

    fireEvent.click(card(/cash after service/i));

    expect(dots(/pay online/i)).toHaveLength(0);
    expect(dots(/cash after service/i)).toHaveLength(1);
  });

  it("keeps a 2 px border in both states, so the card doesn't resize on selection", () => {
    render(<Harness />);
    const cls = classes(card(/pay online/i));
    expect(cls).toContain("border-2");
    expect(cls.filter((c) => /^border$|^border-\d$/.test(c))).toEqual(["border-2"]);
    expect(cls).toContain("min-h-14");
  });

  describe.each(Object.entries(appThemes()))("contrast, %s theme", (_, theme) => {
    it("border and dot ≥ 3:1 on the card, empty circle ≥ 3:1, text ≥ 4.5:1", () => {
      render(<Harness />);
      const item = card(/pay online/i);
      const cardCls = classes(item);
      const parts = item.querySelectorAll(":scope > span");
      const circle = parts[0];
      const text = parts[parts.length - 1];
      const circleCls = classes(circle);
      const dot = classes(item.querySelector("span[data-state]")!);
      const [label, caption] = text.querySelectorAll("span");
      const c = (a: string, b: string) => contrast(theme.get(a)!, theme.get(b)!);
      const surface = token(cardCls, "bg");

      expect(c(token(cardCls, "border", "data-[state=checked]:"), surface)).toBeGreaterThanOrEqual(
        3,
      );
      expect(c(token(dot, "bg"), surface)).toBeGreaterThanOrEqual(3);
      expect(c(token(circleCls, "border"), surface)).toBeGreaterThanOrEqual(3);
      expect(c(token(classes(label), "text"), surface)).toBeGreaterThanOrEqual(4.5);
      expect(c(token(classes(caption), "text"), surface)).toBeGreaterThanOrEqual(4.5);
    });
  });
});
