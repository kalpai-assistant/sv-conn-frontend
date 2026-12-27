// Per-step persistence for the provider onboarding wizard (SVC-93) so a
// kill/restart resumes at the last step. Only the step + text fields are stored;
// captured images (Blobs) are kept in memory and re-captured if the app restarts.
//
// SVC-554: one draft per user, under an `sc_` key so `clearSession` sweeps it
// at logout. It used to be one key for the whole phone, so the next provider
// to sign in opened the wizard on the previous person's details.
const KEY_PREFIX = "sc_provider_onboarding_";

/**
 * The old key, shared by everyone on the phone. Deleted, never read: nobody
 * can tell whose draft it is. `clearSession` deletes it too, for a phone where
 * nobody opens the wizard again.
 */
export const LEGACY_DRAFT_KEY = "provider-onboarding";

/**
 * SVC-507 moved the services step from last to first. The steps are now:
 * 0 welcome, 1 services (then the earnings card), 2 about, 3 KYC,
 * 4 service area, 5 payout.
 *
 * A draft without `v: 2` was saved under the old order (1 about, 2 KYC,
 * 3 area, 4 payout, 5 services), so its step number points at a different
 * screen now. `migrateDraft` maps it to the same screen.
 */
export const DRAFT_VERSION = 2;

// Old step number → the same screen's new number.
const OLD_TO_NEW_STEP: Record<number, number> = { 0: 0, 1: 2, 2: 3, 3: 4, 4: 5, 5: 1 };

export interface OnboardingDraft {
  step: number;
  name: string;
  languages: string[];
  // SVC-337. Absent from drafts saved before this field existed.
  businessName?: string;
  // SVC-507. Absent from drafts saved under the old step order.
  v?: number;
  // The provider has been past the services step in this run of the wizard.
  servicesDone?: boolean;
  // Every other step is already behind them, so the services step finishes
  // the wizard instead of going on to "about". Set for a provider who was on
  // the old last step (services), or who reaches the end without services.
  finishAfterServices?: boolean;
  // SVC-511: the arrival celebration on payout has played, so reopening the
  // wizard there does not play it again. Absent = not yet.
  celebrated?: boolean;
}

/**
 * A stored draft in the current order. An old draft keeps its screen: old step
 * 5 (services, the last step then) becomes step 1 and finishes after it; old
 * steps 1–4 move up one, with services still to come at the end.
 */
export function migrateDraft(raw: Partial<OnboardingDraft>): Partial<OnboardingDraft> {
  if (raw.v === DRAFT_VERSION || raw.step === undefined) return raw;
  const step = OLD_TO_NEW_STEP[raw.step] ?? 0;
  return {
    ...raw,
    v: DRAFT_VERSION,
    step,
    servicesDone: false,
    finishAfterServices: raw.step === 5,
  };
}

/** Where the services step's Continue goes: on to "about", or done. */
export function nextAfterServices(draft: Partial<OnboardingDraft>): "about" | "finish" {
  return draft.finishAfterServices ? "finish" : "about";
}

/**
 * Where the payout step (the last one) goes: done, or back to services for a
 * provider who started under the old order and so hasn't picked any yet.
 */
export function nextAfterPayout(draft: Partial<OnboardingDraft>): "services" | "finish" {
  return draft.servicesDone ? "finish" : "services";
}

export function loadOnboardingDraft(userId: string | undefined): Partial<OnboardingDraft> {
  if (typeof window === "undefined") return {};
  try {
    window.localStorage.removeItem(LEGACY_DRAFT_KEY);
    if (!userId) return {};
    const raw = window.localStorage.getItem(KEY_PREFIX + userId);
    return raw ? migrateDraft(JSON.parse(raw) as Partial<OnboardingDraft>) : {};
  } catch {
    return {};
  }
}

export function saveOnboardingDraft(userId: string | undefined, draft: OnboardingDraft): void {
  if (typeof window === "undefined" || !userId) return;
  try {
    window.localStorage.setItem(
      KEY_PREFIX + userId,
      JSON.stringify({ ...draft, v: DRAFT_VERSION }),
    );
  } catch {
    // ignore quota / serialization errors
  }
}

export function clearOnboardingDraft(userId: string | undefined): void {
  if (typeof window === "undefined" || !userId) return;
  try {
    window.localStorage.removeItem(KEY_PREFIX + userId);
  } catch {
    // ignore
  }
}
