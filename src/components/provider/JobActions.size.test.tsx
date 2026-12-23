/**
 * The next action's weight on Pro home (SVC-541), and only there.
 *
 * `size="lg"` makes the step's action the Spec's primary CTA (full width,
 * 48 px, Title-step text) and the Pro's "Can't do this job?" the secondary
 * outline button (h-10). Without it, every step renders as before: SP home
 * (`LiveJobs`, reworked by SVC-538) and the job screens don't pass it.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import type { Booking } from "@/lib/mock-data";

vi.mock("@/hooks/useApi", () => ({
  useCancelBooking: () => ({ mutate: vi.fn(), isPending: false }),
  useMarkEnRoute: () => ({ mutate: vi.fn(), isPending: false }),
  useStartBooking: () => ({ mutate: vi.fn(), isPending: false }),
  useCompleteBooking: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@/hooks/usePro", () => ({
  useProEnRoute: () => ({ mutate: vi.fn(), isPending: false }),
  useProStart: () => ({ mutate: vi.fn(), isPending: false }),
  useProComplete: () => ({ mutate: vi.fn(), isPending: false }),
  useDeclineProJob: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, ...props }: React.PropsWithChildren<Record<string, unknown>>) => (
    <a {...props}>{children}</a>
  ),
  useNavigate: () => vi.fn(),
  useRouterState: ({ select }: { select: (s: unknown) => unknown }) =>
    select({ location: { pathname: "/pro" } }),
}));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));

import { CompleteStep, EnRouteStep } from "@/components/provider/JobActions";
import { LiveJobs } from "@/components/provider/LiveJobs";

const LG = ["w-full", "h-12", "rounded-lg", "text-base", "font-semibold", "bg-primary"];

beforeEach(() => vi.clearAllMocks());

describe("size='lg' on the job steps (SVC-541)", () => {
  // FAILURE CAUGHT: the prop is ignored, or one of the Spec's primary-CTA
  // classes is lost (twMerge keeping the default h-9 / rounded-md / text-sm).
  it("makes 'I'm on my way' and 'Mark as Complete' the full-width 48 px primary CTA", () => {
    render(<EnRouteStep bookingId="b1" compact actor="pro" size="lg" />);
    const onMyWay = screen.getByRole("button", { name: /on my way/ });
    expect(onMyWay).toHaveClass(...LG);
    expect(onMyWay).not.toHaveClass("h-9", "rounded-md", "text-sm");

    render(<CompleteStep bookingId="b1" compact actor="pro" size="lg" />);
    const complete = screen.getByRole("button", { name: /Mark as Complete/ });
    expect(complete).toHaveClass(...LG);
    expect(complete).not.toHaveClass("h-9");
  });

  // FAILURE CAUGHT: EnRouteStep doesn't pass `size` on to DeclineProJob, so the
  // Pro's way out stays a bare red link under a 48 px button; or the outline
  // button loses its confirm dialog and declines in one tap.
  it("makes the Pro's 'Can't do this job?' a secondary outline button that still confirms", () => {
    render(<EnRouteStep bookingId="b1" compact actor="pro" size="lg" />);
    const decline = screen.getByRole("button", { name: /Can’t do this job/ });
    expect(decline).toHaveClass("mt-2", "h-10", "w-full", "border", "text-destructive");
    expect(decline).not.toHaveClass("underline-offset-4");

    fireEvent.click(decline);
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  });

  // FAILURE CAUGHT: the outline style becomes the default, which restyles the
  // Pro job detail screen (out of SVC-541's scope).
  it("keeps the decline a red text link without the prop", () => {
    render(<EnRouteStep bookingId="b1" actor="pro" />);
    const decline = screen.getByRole("button", { name: /Can’t do this job/ });
    expect(decline).toHaveClass("text-destructive", "underline-offset-4");
    expect(decline).not.toHaveClass("h-10", "border");
  });

  // FAILURE CAUGHT: SP home changes with it, by LiveJobs passing the prop or
  // `lg` becoming the default. SVC-538 just shipped SP home; its next-action
  // size stays as it is (a follow-up if wanted).
  it("leaves SP home's next action at the default size", () => {
    const job = {
      id: "j1",
      status: "ACCEPTED",
      service: { name: "Bathroom deep cleaning" },
      address: { full: "" },
      providerPayout: 349,
      scheduledAt: "",
      createdAt: "2026-09-16T10:00:00Z",
      statusHistory: [],
    } as unknown as Booking;
    render(<LiveJobs jobs={[job]} isLoading={false} isError={false} />);
    const onMyWay = screen.getByRole("button", { name: /on my way/ });
    expect(onMyWay).toHaveClass("w-full", "h-9");
    expect(onMyWay).not.toHaveClass("h-12", "text-base");
  });
});
