/**
 * onboarding-earnings.ts (SVC-490, SVC-507).
 *
 * Step 0 shows the placeholder; the card after the services step shows the
 * backend's per-service ranges, but only `confidence: "high"` ones, and falls
 * back to the placeholder on anything else.
 */
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const apiFetch = vi.fn();
vi.mock("@/lib/api", () => ({ apiFetch: (path: string) => apiFetch(path) }));

import {
  earningsLines,
  getOnboardingEarningsPlaceholder,
  MAX_EARNINGS_LINES,
  useOnboardingEarnings,
} from "./onboarding-earnings";

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

const high = (low: number, hi: number) => ({ low, high: hi, confidence: "high" as const });
const LOW = { low: 0, high: 0, confidence: "low" as const };

beforeEach(() => vi.clearAllMocks());

describe("placeholder", () => {
  // Catches: "low becomes > high after a careless edit, hero renders
  // '₹25,000–₹8,000'." Low must stay strictly less than high.
  it("placeholder range has low < high", () => {
    const range = getOnboardingEarningsPlaceholder();
    expect(range.low).toBeGreaterThan(0);
    expect(range.high).toBeGreaterThan(range.low);
  });

  // Catches: "placeholder label drops, hero accidentally reads as a specific
  // service claim."
  it('placeholder range is tagged confidence="placeholder"', () => {
    expect(getOnboardingEarningsPlaceholder().confidence).toBe("placeholder");
  });
});

describe("earningsLines", () => {
  // Catches: a "low" answer (0/0) rendered as "₹0–₹0 a month", or a figure
  // the backend doesn't trust shown at all.
  it("keeps only high-confidence answers", () => {
    expect(
      earningsLines([
        { serviceId: "a", data: LOW },
        { serviceId: "b", data: undefined },
        { serviceId: "c", data: high(1000, 2000) },
      ]),
    ).toEqual([{ serviceId: "c", low: 1000, high: 2000 }]);
  });

  // Catches: lines in pick order (a weak service first) or an unbounded list
  // pushing Continue off screen.
  it("sorts by high, highest first, and caps the list", () => {
    const answers = [100, 400, 200, 300].map((h, i) => ({
      serviceId: `s${i}`,
      data: high(h / 2, h),
    }));
    const lines = earningsLines(answers);
    expect(lines.map((l) => l.high)).toEqual([400, 300, 200]);
    expect(lines).toHaveLength(MAX_EARNINGS_LINES);
  });
});

describe("useOnboardingEarnings", () => {
  // Catches: the step-0 call fetching anything, or changing shape.
  it("with no services returns the placeholder and fetches nothing", () => {
    const { result } = renderHook(() => useOnboardingEarnings(), { wrapper });
    expect(result.current).toMatchObject({ ...getOnboardingEarningsPlaceholder(), lines: [] });
    expect(apiFetch).not.toHaveBeenCalled();
  });

  // Catches: a request with an empty pincode (a guaranteed 400) when the
  // location was denied.
  it("without a pincode fetches nothing", () => {
    const { result } = renderHook(() => useOnboardingEarnings(["a"], null), { wrapper });
    expect(result.current.lines).toEqual([]);
    expect(apiFetch).not.toHaveBeenCalled();
  });

  // Catches: the wrong path or params (the backend reads service_id and
  // pincode), or the answer not reaching the lines.
  it("asks per service with the pincode and returns the high lines", async () => {
    apiFetch.mockImplementation((path: string) =>
      Promise.resolve(path.includes("service_id=a") ? high(30000, 45000) : LOW),
    );
    const { result } = renderHook(() => useOnboardingEarnings(["a", "b"], "560037"), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(apiFetch).toHaveBeenCalledWith(
      "/providers/onboarding/earnings-range?service_id=a&pincode=560037",
    );
    expect(result.current.lines).toEqual([{ serviceId: "a", low: 30000, high: 45000 }]);
  });

  // Catches: an API error surfacing instead of quietly falling back.
  it("treats an error as no line", async () => {
    apiFetch.mockRejectedValue(new Error("500"));
    const { result } = renderHook(() => useOnboardingEarnings(["a"], "560037"), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.lines).toEqual([]);
  });
});
