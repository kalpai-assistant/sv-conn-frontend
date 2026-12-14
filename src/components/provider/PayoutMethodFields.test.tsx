/**
 * The UPI / bank choice (SVC-526 C3, then F1 ChoiceCards).
 *
 * FAILURE CAUGHT:
 * - the selection stops following the provider's pick, so the form submits
 *   one method while showing the other as chosen;
 * - the fields stop following the method: bank details asked for under UPI,
 *   or a UPI ID under bank, which the backend refuses (one method per request,
 *   both is a 422);
 * - the choice loses its radio semantics, so a screen reader hears two plain
 *   buttons and no "selected".
 *
 * The look (2 px primary border, primary dot, contrast in both themes) is
 * pinned once in ChoiceCards.test.tsx; this pins the payout form's use of it.
 */
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

import { PayoutMethodFields } from "@/components/provider/PayoutMethodFields";
import { usePayoutMethodForm } from "@/hooks/usePayoutMethodForm";

function Harness() {
  const form = usePayoutMethodForm();
  return <PayoutMethodFields form={form} />;
}

const upi = () => screen.getByRole("radio", { name: /^UPI ID/ });
const bank = () => screen.getByRole("radio", { name: /^Bank account/ });

describe("PayoutMethodFields method choice", () => {
  it("is one radio group, UPI chosen to begin with, and the choice follows a switch", () => {
    render(<Harness />);

    expect(screen.getByRole("radiogroup", { name: "Payout method" })).toBeInTheDocument();
    expect(upi()).toHaveAttribute("aria-checked", "true");
    expect(bank()).toHaveAttribute("aria-checked", "false");

    fireEvent.click(bank());

    expect(bank()).toHaveAttribute("aria-checked", "true");
    expect(upi()).toHaveAttribute("aria-checked", "false");
  });

  it("says what each choice means", () => {
    render(<Harness />);
    expect(upi()).toHaveTextContent("Paid to your UPI ID");
    expect(bank()).toHaveTextContent("Paid to your bank account");
  });

  it("asks only for the chosen method's details", () => {
    render(<Harness />);

    expect(screen.getByLabelText("UPI ID")).toBeInTheDocument();
    expect(screen.queryByLabelText("Account number")).toBeNull();
    expect(screen.queryByLabelText("IFSC code")).toBeNull();

    fireEvent.click(bank());

    expect(screen.queryByLabelText("UPI ID")).toBeNull();
    expect(screen.getByLabelText("Account number")).toBeInTheDocument();
    expect(screen.getByLabelText("IFSC code")).toBeInTheDocument();
  });
});
