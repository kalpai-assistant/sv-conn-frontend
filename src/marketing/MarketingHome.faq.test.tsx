/**
 * The cancellation rule in the website's FAQ (SVC-554).
 *
 * What is charged (backend SVC-178): nothing until a professional accepts,
 * then a flat ₹49 on bookings paid online, never on cash.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MarketingHome } from "@/marketing/MarketingHome";

vi.mock("@/marketing/analytics", () => ({ trackEvent: vi.fn() }));

beforeEach(() => {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
  globalThis.IntersectionObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof IntersectionObserver;
});

describe("website FAQ", () => {
  // FAILURE CAUGHT: eazyserv.com saying it is free until the professional is
  // on the way, when the fee starts at acceptance.
  it("states the real rule on the website", () => {
    render(<MarketingHome />);

    const answer = screen.getByText("Can I cancel after booking?").closest("details")!;
    expect(answer).toHaveTextContent(
      "Cancellation is free until a professional accepts your booking. After that, a ₹49 fee applies to bookings paid online and is taken out of your refund. Cash bookings have no cancellation fee.",
    );
    expect(answer).not.toHaveTextContent(/free before a professional is en route/);
  });
});
