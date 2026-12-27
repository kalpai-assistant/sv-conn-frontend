/**
 * The cancellation rule in the app's fallback FAQ (SVC-554).
 *
 * What is charged (backend SVC-178): nothing until a professional accepts,
 * then a flat ₹49 on bookings paid online, never on cash.
 */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FAQSection } from "@/components/service/FAQSection";

describe("fallback FAQ", () => {
  // FAILURE CAUGHT: the app's fallback FAQ (353 of 363 services) promising
  // free cancellation by the clock, or not saying cash is never charged.
  it("states the real rule on a service without its own FAQs", async () => {
    render(<FAQSection faqs={[]} />);
    await userEvent.click(screen.getByRole("button", { name: "Can I reschedule or cancel?" }));

    const answer = screen.getByText(/You can reschedule up to 2 hours before your slot/);
    expect(answer).toHaveTextContent(
      "Cancelling is free until a professional accepts your booking. After that, a ₹49 fee applies if you paid online. Cash bookings have no cancellation fee.",
    );
    // The 2 hours are about rescheduling only.
    expect(answer.textContent!.split("Cancelling is free")[1]).not.toMatch(/2 hours/);
  });
});
