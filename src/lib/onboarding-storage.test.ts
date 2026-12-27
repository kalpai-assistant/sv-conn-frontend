/**
 * SVC-507 moved the services step from last (old step 5) to first (step 1).
 * A provider mid-wizard when the update lands has a draft numbered in the old
 * order; these lock that they resume on the same screen and still get to pick
 * services exactly once.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { clearSession } from "./session";
import {
  clearOnboardingDraft,
  DRAFT_VERSION,
  loadOnboardingDraft,
  migrateDraft,
  nextAfterPayout,
  nextAfterServices,
  saveOnboardingDraft,
} from "./onboarding-storage";

const USER = "sp-a";
const KEY = "sc_provider_onboarding_sp-a";

beforeEach(() => window.localStorage.clear());

describe("migrateDraft — old step order → new", () => {
  // Catches: an old draft read with the new numbering, e.g. a provider who
  // was on old step 3 (service area) resuming on new step 3 (KYC) and being
  // asked for their Aadhaar again.
  it.each([
    [0, 0, "welcome"],
    [1, 2, "about"],
    [2, 3, "KYC"],
    [3, 4, "service area"],
    [4, 5, "payout"],
    [5, 1, "services"],
  ])("old step %i resumes on new step %i (%s)", (oldStep, newStep) => {
    expect(migrateDraft({ step: oldStep }).step).toBe(newStep);
  });

  // Catches: a provider on old step 5 (services, the end of the old flow)
  // being walked through about / KYC / area / payout a second time.
  it("old step 5 (services) finishes right after services", () => {
    const draft = migrateDraft({ step: 5, name: "Rohan" });
    expect(draft).toMatchObject({ step: 1, v: DRAFT_VERSION, finishAfterServices: true });
    expect(nextAfterServices(draft)).toBe("finish");
  });

  // Catches: a provider who started under the old order (services came last)
  // finishing at payout without ever picking a service.
  it("an old mid-flow draft still has services ahead, after payout", () => {
    const draft = migrateDraft({ step: 3 });
    expect(draft).toMatchObject({ step: 4, servicesDone: false, finishAfterServices: false });
    expect(nextAfterPayout(draft)).toBe("services");
  });

  // Catches: migrating twice (a v2 step 1 = services read as old step 1 =
  // about, sending the provider forward a step on every launch).
  it("leaves a current-order draft alone", () => {
    const v2 = { step: 1, v: DRAFT_VERSION, name: "Rohan" };
    expect(migrateDraft(v2)).toBe(v2);
  });

  // Catches: a fresh install (no draft) migrated into step 0 + flags, which
  // would then look like an old draft that still owes services.
  it("leaves an empty draft empty", () => {
    expect(migrateDraft({})).toEqual({});
  });
});

describe("routing after services and payout (new flow)", () => {
  // Catches: a fresh provider's services step ending the wizard, or payout
  // looping back to services after they were done.
  it("a fresh provider goes services → about, and finishes after payout", () => {
    expect(nextAfterServices({ step: 1, v: DRAFT_VERSION })).toBe("about");
    expect(nextAfterPayout({ step: 5, v: DRAFT_VERSION, servicesDone: true })).toBe("finish");
  });
});

describe("load / save round trip", () => {
  // Catches: the migration only living in the pure function, so a real
  // stored old draft (no `v`) is still resumed with the old numbering.
  it("loads a stored old-order draft at old step 5 onto services", () => {
    window.localStorage.setItem(KEY, JSON.stringify({ step: 5, name: "Rohan", languages: [] }));
    expect(loadOnboardingDraft(USER)).toMatchObject({ step: 1, finishAfterServices: true });
  });

  it("loads a stored old-order draft at old step 3 onto the service area", () => {
    window.localStorage.setItem(KEY, JSON.stringify({ step: 3, name: "Rohan", languages: [] }));
    expect(loadOnboardingDraft(USER)).toMatchObject({ step: 4, servicesDone: false });
  });

  // Catches: a save without the version, so the next launch migrates a
  // current draft as if it were old.
  it("stamps every save with the current version", () => {
    saveOnboardingDraft(USER, { step: 1, name: "", languages: [] });
    expect(JSON.parse(window.localStorage.getItem(KEY) ?? "{}").v).toBe(DRAFT_VERSION);
    expect(loadOnboardingDraft(USER).step).toBe(1);
  });
});

describe("one draft per user (SVC-554)", () => {
  const draftOfA = { step: 3, name: "Person A", languages: ["Hindi"], businessName: "A Services" };

  // FAILURE CAUGHT: one key for everyone, so the next provider on a shared
  // phone opens the wizard on the previous person's name and business.
  it("never gives one user another user's draft", () => {
    saveOnboardingDraft("sp-a", draftOfA);
    expect(loadOnboardingDraft("sp-b")).toEqual({});
    saveOnboardingDraft("sp-b", { step: 1, name: "", languages: [] });
    expect(loadOnboardingDraft("sp-a")).toMatchObject(draftOfA);
  });

  // FAILURE CAUGHT: finishing the wizard clearing someone else's draft, or
  // leaving one's own behind.
  it("clears only the user's own draft", () => {
    saveOnboardingDraft("sp-a", draftOfA);
    saveOnboardingDraft("sp-b", { step: 1, name: "", languages: [] });
    clearOnboardingDraft("sp-b");
    expect(loadOnboardingDraft("sp-b")).toEqual({});
    expect(loadOnboardingDraft("sp-a")).toMatchObject(draftOfA);
  });

  // FAILURE CAUGHT: the old shared draft adopted by whoever opens the wizard
  // first after the update. Nobody can tell whose it is.
  it("deletes the old shared draft on load and never returns it", () => {
    window.localStorage.setItem("provider-onboarding", JSON.stringify({ ...draftOfA, v: 2 }));
    expect(loadOnboardingDraft("sp-b")).toEqual({});
    expect(window.localStorage.getItem("provider-onboarding")).toBeNull();
  });

  // FAILURE CAUGHT: a missing id building a key such as
  // "sc_provider_onboarding_undefined", which every such user would share.
  it("stores nothing without a user", () => {
    saveOnboardingDraft(undefined, draftOfA);
    expect(window.localStorage).toHaveLength(0);
    expect(loadOnboardingDraft(undefined)).toEqual({});
  });

  // FAILURE CAUGHT: a draft outliving logout: a key clearSession's `sc_`
  // sweep misses, or the old key left on a phone where nobody opens the
  // wizard again.
  it("clearSession removes every draft, the old one included", () => {
    saveOnboardingDraft("sp-a", draftOfA);
    window.localStorage.setItem("provider-onboarding", JSON.stringify(draftOfA));
    clearSession(new QueryClient());
    expect(window.localStorage).toHaveLength(0);
  });
});
