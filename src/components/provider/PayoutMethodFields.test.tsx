/**
 * The UPI / bank toggle's selected state (SVC-526 C3).
 *
 * FAILURE CAUGHT: the selected option goes back to a low-contrast marker. On
 * device, the old `bg-background ring-1 ring-border` measured 1.14:1 (light)
 * and 1.23:1 (dark) against the `bg-secondary/50` track, under the 3:1 a
 * state indicator needs. The fix uses the bookings segment's pattern, a
 * `bg-primary` fill, so this pins that the selected option, and only that
 * option, carries it, and that it moves when the provider switches.
 */
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

import { PayoutMethodFields } from "@/components/provider/PayoutMethodFields";
import { usePayoutMethodForm } from "@/hooks/usePayoutMethodForm";

function Harness() {
  const form = usePayoutMethodForm();
  return <PayoutMethodFields form={form} />;
}

const option = (name: string) => screen.getByRole("button", { name });

describe("PayoutMethodFields method toggle", () => {
  it("fills only the selected option with the primary colour, and the fill follows a switch", () => {
    render(<Harness />);

    expect(option("UPI ID")).toHaveClass("bg-primary", "text-primary-foreground");
    expect(option("Bank account")).not.toHaveClass("bg-primary");

    fireEvent.click(option("Bank account"));

    expect(option("Bank account")).toHaveClass("bg-primary", "text-primary-foreground");
    expect(option("UPI ID")).not.toHaveClass("bg-primary");
  });

  it("no longer marks the selection with the hairline ring", () => {
    render(<Harness />);
    expect(option("UPI ID")).not.toHaveClass("ring-1");
  });
});
