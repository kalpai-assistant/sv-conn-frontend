/**
 * SVC-548: the review count in the sheet's summary, "★ 4.8 · 1.2k reviews".
 *
 * Floors, never rounds: 1 250 reviews reads "1.2k", not "1.3k". A rounded
 * count would claim reviews the service doesn't have.
 */
import { describe, expect, it } from "vitest";
import { formatCompactCount } from "@/lib/format-count";

describe("formatCompactCount", () => {
  // FAILURE CAUGHT: small counts getting a suffix or a decimal.
  it.each([
    [9, "9"],
    [10, "10"],
    [999, "999"],
  ])("%i → %s (below 1k, as is)", (n, out) => {
    expect(formatCompactCount(n)).toBe(out);
  });

  // FAILURE CAUGHT: "1.0k", or Math.round overclaiming (1 250 → "1.3k",
  // 999 999 → "1000.0k" / "1M").
  it.each([
    [1000, "1k"],
    [1099, "1k"],
    [1200, "1.2k"],
    [1234, "1.2k"],
    [1250, "1.2k"],
    [1299, "1.2k"],
    [12345, "12.3k"],
    [999999, "999.9k"],
    [1000000, "1M"],
    [1250000, "1.2M"],
  ])("%i → %s", (n, out) => {
    expect(formatCompactCount(n)).toBe(out);
  });
});
