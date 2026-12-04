/**
 * The root guard's "send this provider to onboarding" rule (__root.tsx).
 *
 * SVC-507 put services first, so a provider can now have picked services and
 * still have no name or no KYC. They must still be held in onboarding, and a
 * provider past KYC must still be let out.
 */
import { describe, expect, it } from "vitest";
import { isOnboardingIncomplete } from "./onboarding-gate";

describe("isOnboardingIncomplete", () => {
  // Catches: a provider who only picked services (no name yet) getting into
  // the app with no business, no KYC and no area.
  it("holds a provider with no name", () => {
    expect(isOnboardingIncomplete(null, "pending")).toBe(true);
    expect(isOnboardingIncomplete("", "pending")).toBe(true);
  });

  // Catches: a provider who named themselves (step 2) but never submitted
  // KYC (step 3) being released.
  it("holds a named provider whose KYC is still pending", () => {
    expect(isOnboardingIncomplete("Rohan", "pending")).toBe(true);
  });

  // Catches: the gate trapping a provider past KYC in onboarding for ever,
  // e.g. while waiting for review or after a rejection (Home shows the fix).
  it.each(["submitted", "verified", "rejected"])(
    "lets out a named provider whose KYC is %s",
    (status) => {
      expect(isOnboardingIncomplete("Rohan", status)).toBe(false);
    },
  );
});
