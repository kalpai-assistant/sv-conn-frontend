/**
 * Whether the root guard sends a provider (back) into onboarding.
 *
 * Incomplete = no name yet, or KYC never submitted (`pending`). Once KYC is
 * submitted / verified / rejected the provider is free to use the app; any
 * steps left after KYC (service area, payout) are picked up elsewhere (the
 * missing-area gate, Profile).
 *
 * SVC-507 moved services to the first step. That changes nothing here: a
 * provider who has picked services but not yet named themselves or submitted
 * KYC is still incomplete, and resuming lands on the saved step.
 */
export function isOnboardingIncomplete(
  userName: string | null | undefined,
  kycStatus: string | null | undefined,
): boolean {
  return !userName || kycStatus === "pending";
}
