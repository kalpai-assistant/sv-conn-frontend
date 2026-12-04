/**
 * Earnings ranges shown on provider onboarding (SVC-490, SVC-507).
 *
 * Two places use them:
 * - The step-0 welcome hero shows a city-generic placeholder (the SP hasn't
 *   picked a service yet). `useOnboardingEarnings()` with no args.
 * - The earnings card right after the services step shows the real range per
 *   picked service from `GET /providers/onboarding/earnings-range` (SVC-507),
 *   e.g. "AC Repair: ₹30,000–₹45,000/month". `useOnboardingEarnings(ids, pin)`.
 *
 * The backend answers `confidence: "low"` (with 0/0) when it has too little
 * data, doesn't know the pincode's city, or the service is off. A low answer,
 * an error, a request still in flight, and a missing pincode (location
 * denied or not resolved) all mean the same thing here: no line for that
 * service. With no line at all, the card shows the placeholder copy instead.
 * Nothing here ever blocks a step.
 *
 * Money is in whole rupees, as the backend returns it (not paise).
 */
import { useQueries } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import type { components } from "@/types/api";

export type EarningsConfidence = "high" | "low" | "placeholder";

export interface OnboardingEarningsRange {
  /** Monthly low, in rupees (not paise — this surface never deals in paise). */
  low: number;
  /** Monthly high, in rupees. */
  high: number;
  confidence: EarningsConfidence;
}

export type EarningsRangeResponse = components["schemas"]["EarningsRangeResponse"];

/** One service's real range, for the post-services card. */
export interface ServiceEarningsLine {
  serviceId: string;
  low: number;
  high: number;
}

/** At most this many services are asked about and shown. */
export const MAX_EARNINGS_LINES = 3;

// Placeholder range until SVC-495 wires real data. Chosen as the 25th/75th
// percentile of informal-sector service-provider monthly earnings in Tier-1
// Indian cities (NSSO 2022–23, informal workers in services). Deliberately
// broad because the real variance by service IS this wide — plumbers in
// Bangalore vs cleaners in Pune are genuinely different numbers.
const PLACEHOLDER_RANGE: OnboardingEarningsRange = {
  low: 8000,
  high: 25000,
  confidence: "placeholder",
};

/**
 * The lines worth showing: services whose answer came back `high`, highest
 * `high` first, at most `MAX_EARNINGS_LINES`. Missing / low answers drop out.
 */
export function earningsLines(
  answers: ReadonlyArray<{ serviceId: string; data: EarningsRangeResponse | undefined }>,
): ServiceEarningsLine[] {
  return answers
    .filter(
      (a): a is { serviceId: string; data: EarningsRangeResponse } => a.data?.confidence === "high",
    )
    .map((a) => ({ serviceId: a.serviceId, low: a.data.low, high: a.data.high }))
    .sort((x, y) => y.high - x.high)
    .slice(0, MAX_EARNINGS_LINES);
}

export interface OnboardingEarnings extends OnboardingEarningsRange {
  /** Real per-service ranges, empty when there are none to show. */
  lines: ServiceEarningsLine[];
  /** Some request is still in flight. */
  loading: boolean;
}

/**
 * With no services (step 0), the placeholder and no lines. With services and a
 * pincode, one cached query per service (the first `MAX_EARNINGS_LINES`), and
 * the lines from `earningsLines`. Without a pincode, nothing is fetched.
 */
export function useOnboardingEarnings(
  serviceIds: readonly string[] = [],
  pincode: string | null = null,
): OnboardingEarnings {
  const asked = pincode ? serviceIds.slice(0, MAX_EARNINGS_LINES) : [];
  const results = useQueries({
    queries: asked.map((serviceId) => ({
      queryKey: ["onboardingEarningsRange", serviceId, pincode],
      queryFn: () =>
        apiFetch<EarningsRangeResponse>(
          `/providers/onboarding/earnings-range?service_id=${encodeURIComponent(
            serviceId,
          )}&pincode=${encodeURIComponent(pincode ?? "")}`,
        ),
      // The backend caches an hour per service and city too.
      staleTime: 60 * 60 * 1000,
      retry: false,
    })),
  });
  const lines = earningsLines(asked.map((serviceId, i) => ({ serviceId, data: results[i]?.data })));
  return {
    ...PLACEHOLDER_RANGE,
    lines,
    loading: results.some((r) => r.isPending),
  };
}

/** Non-hook access for tests + the rare caller that needs it sync. */
export function getOnboardingEarningsPlaceholder(): OnboardingEarningsRange {
  return PLACEHOLDER_RANGE;
}
