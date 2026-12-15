/**
 * Confirm haptics on the job's two commitments (SVC-526 F3): "I'm on my way"
 * and "Mark as complete" each give one light tick.
 *
 * FAILURE CAUGHT:
 * - the tick is lost in a refactor of the step (no feel on the two actions a
 *   provider does without looking at the phone);
 * - "On my way" ticks on a failed request, telling the provider it landed when
 *   the error toast says it didn't;
 * - "Mark as complete" waits for the server, which only hears about it after
 *   the undo window, so the tap feels dead for seven seconds; or it ticks
 *   twice for one tap.
 *
 * `@/lib/haptics` is mocked at its source, the module JobActions imports; its
 * own web no-op guard is covered by src/lib/haptics.test.ts.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

const { enRouteMutate, completeMutate, hapticImpactLight } = vi.hoisted(() => ({
  enRouteMutate: vi.fn(),
  completeMutate: vi.fn(),
  hapticImpactLight: vi.fn(),
}));

vi.mock("@/hooks/useApi", () => ({
  useCancelBooking: () => ({ mutate: vi.fn(), isPending: false }),
  useMarkEnRoute: () => ({ mutate: enRouteMutate, isPending: false }),
  useStartBooking: () => ({ mutate: vi.fn(), isPending: false }),
  useCompleteBooking: () => ({ mutate: completeMutate, isPending: false }),
}));
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  useRouterState: ({ select }: { select: (s: unknown) => unknown }) =>
    select({ location: { pathname: "/provider/bookings/b1" } }),
}));
vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
}));
vi.mock("@/lib/haptics", () => ({ hapticImpactLight }));

import { CompleteStep, EnRouteStep } from "@/components/provider/JobActions";

type MutateOptions = { onSuccess?: () => void; onError?: (err: unknown) => void };

beforeEach(() => {
  vi.clearAllMocks();
});

describe("I'm on my way", () => {
  it("ticks once when the server accepts the trip", () => {
    enRouteMutate.mockImplementation((_vars: unknown, opts: MutateOptions) => opts.onSuccess?.());
    render(<EnRouteStep bookingId="b1" />);

    fireEvent.click(screen.getByRole("button", { name: /on my way/i }));

    expect(enRouteMutate).toHaveBeenCalledOnce();
    expect(hapticImpactLight).toHaveBeenCalledOnce();
  });

  it("does not tick when the request fails", () => {
    enRouteMutate.mockImplementation((_vars: unknown, opts: MutateOptions) =>
      opts.onError?.(new Error("offline")),
    );
    render(<EnRouteStep bookingId="b1" />);

    fireEvent.click(screen.getByRole("button", { name: /on my way/i }));

    expect(hapticImpactLight).not.toHaveBeenCalled();
  });
});

describe("Mark as complete", () => {
  it("ticks once on the tap, before the request goes out after the undo window", () => {
    vi.useFakeTimers();
    try {
      render(<CompleteStep bookingId="b1" />);

      fireEvent.click(screen.getByRole("button", { name: /mark as complete/i }));

      expect(hapticImpactLight).toHaveBeenCalledOnce();
      expect(completeMutate).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
