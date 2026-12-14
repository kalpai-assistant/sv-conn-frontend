/**
 * Segmented, the shared view switch (SVC-526 F1).
 *
 * FAILURE CAUGHT:
 * - the selected option goes back to a low-contrast marker. The white card /
 *   hairline ring it replaced measured 1.1–1.2:1 on device (SVC-526 C3); a
 *   state indicator needs 3:1 against its track and its label 4.5:1;
 * - the radio semantics are lost (a screen reader hears plain buttons, no
 *   "selected"), or the arrow keys stop moving the selection;
 * - four options lose the dense label, and "This month" overflows a quarter of
 *   a 339 px phone (SVC-525).
 *
 * Contrast is measured on the tokens the rendered classes name, in both
 * themes, so a class edit that picks a weaker token fails here. Keyboard and
 * roving focus are Radix's; this checks the behaviour, not its internals.
 */
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { Segmented } from "@/components/Segmented";
import { appThemes, contrast } from "@/test/contrast";

function Harness({ count = 2 }: { count?: 2 | 4 }) {
  const all = [
    { value: "active", label: "Active" },
    { value: "past", label: "Past" },
    { value: "c", label: "Third" },
    { value: "d", label: "Fourth" },
  ] as const;
  const [value, setValue] = useState<string>("active");
  return (
    <Segmented<string>
      value={value}
      onValueChange={setValue}
      label="Bookings"
      options={all.slice(0, count)}
    />
  );
}

const radio = (name: string) => screen.getByRole("radio", { name });

/** The token a `prefix-<token>` class names, optionally under a variant. */
function token(className: string, prefix: "bg" | "text", variant = ""): string {
  const re = new RegExp(
    `(?:^|\\s)${variant.replace(/[[\]=]/g, "\\$&")}${prefix}-([a-z-]+)(?=\\s|$)`,
  );
  const m = className.match(re);
  if (!m) throw new Error(`no ${variant}${prefix}-* in "${className}"`);
  return m[1];
}

describe("Segmented", () => {
  it("is a named radio group whose checked option follows a click", () => {
    render(<Harness />);

    expect(screen.getByRole("radiogroup", { name: "Bookings" })).toBeInTheDocument();
    expect(radio("Active")).toHaveAttribute("aria-checked", "true");
    expect(radio("Past")).toHaveAttribute("aria-checked", "false");

    fireEvent.click(radio("Past"));

    expect(radio("Past")).toHaveAttribute("aria-checked", "true");
    expect(radio("Active")).toHaveAttribute("aria-checked", "false");
  });

  it("moves the selection with the arrow keys, wrapping at the end", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(radio("Active"));
    // Radix checks an option when it takes focus while an arrow key is down,
    // and moves focus a tick after the keydown. A finger on a real key is
    // still down by then; user-event releases at once unless told to hold.
    await user.keyboard("{ArrowRight>}");
    await waitFor(() => expect(radio("Past")).toHaveAttribute("aria-checked", "true"));
    await user.keyboard("{/ArrowRight}");

    await user.keyboard("{ArrowRight>}");
    await waitFor(() => expect(radio("Active")).toHaveAttribute("aria-checked", "true"));
    await user.keyboard("{/ArrowRight}");
  });

  it("is at least 44 px tall", () => {
    render(<Harness />);
    expect(radio("Active").className).toMatch(/(?:^|\s)min-h-11(?:\s|$)/);
  });

  it("gives four options the dense label, and two or three the regular one", () => {
    const { unmount } = render(<Harness count={4} />);
    expect(radio("Fourth").className).toMatch(/(?:^|\s)text-xs(?:\s|$)/);
    unmount();

    render(<Harness />);
    expect(radio("Past").className).toMatch(/(?:^|\s)text-sm(?:\s|$)/);
  });

  describe.each(Object.entries(appThemes()))("contrast, %s theme", (_, theme) => {
    it("selected fill vs track ≥ 3:1, labels ≥ 4.5:1", () => {
      render(<Harness />);
      const track = token(screen.getByRole("radiogroup").className, "bg");
      const item = radio("Active").className;
      const fill = token(item, "bg", "data-[state=checked]:");
      const label = token(item, "text", "data-[state=checked]:");
      const idle = token(item, "text", "data-[state=unchecked]:");
      const c = (a: string, b: string) => contrast(theme.get(a)!, theme.get(b)!);

      expect(c(fill, track)).toBeGreaterThanOrEqual(3);
      expect(c(label, fill)).toBeGreaterThanOrEqual(4.5);
      expect(c(idle, track)).toBeGreaterThanOrEqual(4.5);
    });
  });
});
