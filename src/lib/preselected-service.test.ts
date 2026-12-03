/**
 * SVC-502: slug + stash primitives.
 *
 * Each test here locks a specific failure mode the deep-link handoff would
 * otherwise suffer:
 *
 *  - A slug that doesn't match the marketing CTA's kebab-case → the user
 *    lands on home with no pre-selection and no obvious reason why. The
 *    slugify tests pin the exact derivation both sides agree on.
 *  - A TTL that doesn't fire → a user who tapped a CTA last week is still
 *    silently preselected on today's launch (the "ambush" failure).
 *  - A corrupt/malicious stash accepted on read → a /`etc`/ slug or a
 *    10KB blob slips into the resolver and the `.find()` loop churns.
 *  - A stale entry not cleared on expiry → a bogus slug sits in storage
 *    across sessions.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearPendingPreselection,
  isValidSlug,
  PENDING_TTL_MS,
  readPendingPreselection,
  slugifyServiceName,
  stashPendingPreselection,
} from "@/lib/preselected-service";

beforeEach(() => {
  window.localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-03T10:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("slugifyServiceName", () => {
  it("lowercases and hyphenates whitespace so marketing + app agree", () => {
    // The whole receiver depends on both sides deriving the same slug from
    // the same service name. A drift here is a silent miss on every CTA.
    expect(slugifyServiceName("Home Deep Cleaning")).toBe("home-deep-cleaning");
  });

  it("collapses non-alphanumeric runs to a single hyphen", () => {
    // Backslashes, punctuation, &, / — a service name like "AC Service & Repair"
    // must not produce "ac-service---repair" with a run of hyphens that the
    // marketing side wouldn't emit.
    expect(slugifyServiceName("AC Service & Repair")).toBe("ac-service-repair");
    expect(slugifyServiceName("RO / Water Purifier")).toBe("ro-water-purifier");
  });

  it("trims leading and trailing hyphens from boundary punctuation", () => {
    expect(slugifyServiceName("  Carpenter  ")).toBe("carpenter");
    expect(slugifyServiceName("/salon/")).toBe("salon");
  });
});

describe("isValidSlug", () => {
  it("accepts well-formed kebab-case", () => {
    expect(isValidSlug("home-deep-cleaning")).toBe(true);
    expect(isValidSlug("ac")).toBe(true);
  });

  it("rejects anything with path-like or special characters", () => {
    // The catalog resolver trusts the slug — a path or shell character here
    // buys the caller nothing except a strange `.find()` iteration.
    expect(isValidSlug("../etc/passwd")).toBe(false);
    expect(isValidSlug("home deep cleaning")).toBe(false);
    expect(isValidSlug("home--deep")).toBe(false);
    expect(isValidSlug("-home")).toBe(false);
    expect(isValidSlug("home-")).toBe(false);
    expect(isValidSlug("")).toBe(false);
  });

  it("caps length so a mega-string can't blow localStorage quota", () => {
    expect(isValidSlug("a".repeat(200))).toBe(false);
  });
});

describe("stash + read round-trip", () => {
  it("returns what was just stashed", () => {
    stashPendingPreselection("home-deep-cleaning");
    expect(readPendingPreselection()).toBe("home-deep-cleaning");
  });

  it("drops an invalid slug on the way in rather than persisting garbage", () => {
    stashPendingPreselection("../etc/passwd");
    expect(readPendingPreselection()).toBeNull();
  });

  it("overwrites the earlier slug — latest tap wins", () => {
    // A user who taps CTA A then CTA B should see B, not A. Last-write-wins
    // keeps the handoff from pinning them to a stale intent.
    stashPendingPreselection("plumbing");
    stashPendingPreselection("carpenter");
    expect(readPendingPreselection()).toBe("carpenter");
  });
});

describe("TTL on read", () => {
  it("returns the slug while still inside the window", () => {
    stashPendingPreselection("home-deep-cleaning");
    vi.advanceTimersByTime(PENDING_TTL_MS - 1);
    expect(readPendingPreselection()).toBe("home-deep-cleaning");
  });

  it("drops the slug once the window has closed — no ambush on a later launch", () => {
    // The "a day later the app surprises me with a cart" failure. 2h cap is
    // the contract; past it, the stash must not resolve.
    stashPendingPreselection("home-deep-cleaning");
    vi.advanceTimersByTime(PENDING_TTL_MS + 1);
    expect(readPendingPreselection()).toBeNull();
  });

  it("clears the expired entry on read so it doesn't reappear later", () => {
    // A TTL that only affects the return value but leaves the row sitting
    // would let a later clock skew or a reader with a different cutoff see
    // the stale slug. Clear-on-expiry closes that door.
    stashPendingPreselection("home-deep-cleaning");
    vi.advanceTimersByTime(PENDING_TTL_MS + 1);
    readPendingPreselection();
    expect(window.localStorage.getItem("pendingPreselectedService")).toBeNull();
  });
});

describe("corrupt storage", () => {
  it("returns null and scrubs the row when the JSON is malformed", () => {
    // Shared device / an older schema / a user who typed into DevTools —
    // anything that leaves the row un-parseable must not throw and must
    // not persist across the next read.
    window.localStorage.setItem("pendingPreselectedService", "not json{");
    expect(readPendingPreselection()).toBeNull();
    expect(window.localStorage.getItem("pendingPreselectedService")).toBeNull();
  });

  it("returns null when the shape is wrong", () => {
    // The right key, the wrong contents — defend against an older version
    // of this module writing a different schema.
    window.localStorage.setItem(
      "pendingPreselectedService",
      JSON.stringify({ slug: "home-deep-cleaning" }), // missing ts
    );
    expect(readPendingPreselection()).toBeNull();
  });

  it("returns null when the slug fails validation after storage", () => {
    // Someone hand-edited localStorage to inject a bad slug. The reader must
    // not trust the row just because it was there.
    window.localStorage.setItem(
      "pendingPreselectedService",
      JSON.stringify({ slug: "../etc/passwd", ts: Date.now() }),
    );
    expect(readPendingPreselection()).toBeNull();
  });
});

describe("clearPendingPreselection", () => {
  it("removes the row so a subsequent read returns null", () => {
    stashPendingPreselection("home-deep-cleaning");
    clearPendingPreselection();
    expect(readPendingPreselection()).toBeNull();
  });

  it("is a no-op when nothing is stashed — no throw", () => {
    expect(() => clearPendingPreselection()).not.toThrow();
  });
});
