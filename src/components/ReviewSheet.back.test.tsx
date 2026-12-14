/**
 * Android back closes the review sheet rather than leaving the tracking page
 * (SVC-550). Back is a dismissal, like the X or an overlay tap: the route
 * counts it as skipped. It never submits.
 *
 * FAILURE CAUGHT: the sheet registers no back interceptor, so back pops
 * /tracking/$bookingId out from under it; or the interceptor stays registered
 * while the sheet is closed and swallows every back press on the page.
 */
import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { ReviewSheet } from "@/components/ReviewSheet";
import { runBackInterceptors } from "@/lib/back-interceptor";

function props(open: boolean, isSubmitting = false) {
  return {
    open,
    isSubmitting,
    onOpenChange: vi.fn(),
    onSubmit: vi.fn(),
    onSkip: vi.fn(),
  };
}

describe("ReviewSheet and the back button", () => {
  it("closes on back while open, and never submits", () => {
    const p = props(true);
    render(<ReviewSheet {...p} />);

    expect(runBackInterceptors()).toBe(true);
    expect(p.onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
    expect(p.onSubmit).not.toHaveBeenCalled();
    expect(p.onSkip).not.toHaveBeenCalled();
  });

  it("still closes while submitting, as the X does", () => {
    const p = props(true, true);
    render(<ReviewSheet {...p} />);

    expect(runBackInterceptors()).toBe(true);
    expect(p.onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
    expect(p.onSubmit).not.toHaveBeenCalled();
  });

  it("claims nothing while closed", () => {
    const p = props(false);
    render(<ReviewSheet {...p} />);

    expect(runBackInterceptors()).toBe(false);
    expect(p.onOpenChange).not.toHaveBeenCalled();
  });

  it("lets go once it closes", () => {
    const p = props(true);
    const { rerender } = render(<ReviewSheet {...p} />);
    rerender(<ReviewSheet {...p} open={false} />);

    expect(runBackInterceptors()).toBe(false);
  });
});
