/**
 * SVC-438: the request form's pure rules: which categories it offers, what a
 * submit error means, and the quota states.
 */
import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api";
import {
  readRequestDraft,
  writeRequestDraft,
  classifySubmitError,
  leafCategoryGroups,
  parsePrice,
  quotaState,
} from "@/lib/service-request";

const cat = (id: string, parentId: string | null, sortOrder: number) => ({
  id,
  name: id.toUpperCase(),
  parentId,
  sortOrder,
});

describe("leafCategoryGroups", () => {
  // FAILURE CAUGHT: offering an L1 that has sub-categories (always a 422 from
  // the server), or losing categories to a grouping bug.
  it("groups L2s under their tile, never offers a parent, keeps a childless L1", () => {
    const groups = leafCategoryGroups([
      cat("plumbing", null, 2),
      cat("cleaning", null, 1),
      cat("deep", "cleaning", 2),
      cat("bathroom", "cleaning", 1),
      cat("orphan", "inactive-tile", 1),
    ]);

    expect(groups).toEqual([
      {
        tile: { id: "cleaning", name: "CLEANING" },
        leaves: [
          { id: "bathroom", name: "BATHROOM" },
          { id: "deep", name: "DEEP" },
        ],
      },
      {
        tile: { id: "plumbing", name: "PLUMBING" },
        leaves: [{ id: "plumbing", name: "PLUMBING" }],
      },
    ]);
  });
});

describe("classifySubmitError", () => {
  // FAILURE CAUGHT: the two 429s collapsing into one message, so an SP with
  // nothing pending is told they have 5, or the 423's date being lost.
  it("tells every status + code apart", () => {
    expect(
      classifySubmitError(
        new ApiError(423, "x", undefined, "SP_REQUEST_BANNED", {
          banned_until: "2026-12-12T10:00:00+00:00",
        }),
      ),
    ).toEqual({ kind: "banned", bannedUntil: "2026-12-12T10:00:00+00:00" });
    expect(classifySubmitError(new ApiError(429, "x", 60, "REQUEST_QUOTA_EXCEEDED"))).toEqual({
      kind: "quota",
    });
    expect(classifySubmitError(new ApiError(429, "x", 60))).toEqual({ kind: "rateLimited" });
    expect(
      classifySubmitError(
        new ApiError(422, "x", undefined, "SERVICE_REQUEST_INVALID", {
          field: "proposed_category_id",
        }),
      ),
    ).toEqual({ kind: "category" });
    expect(classifySubmitError(new ApiError(422, "x"))).toEqual({ kind: "invalid" });
    const hit = {
      service_id: "s1",
      request_id: null,
      service_name: "Window cleaning",
      category_name: "Cleaning",
      score: 0.9,
      source: "catalog" as const,
    };
    expect(
      classifySubmitError(
        new ApiError(409, "x", undefined, "SERVICE_REQUEST_LIKELY_DUPLICATE", { hits: [hit] }),
      ),
    ).toEqual({ kind: "duplicate", hits: [hit] });
    expect(classifySubmitError(new Error("network"))).toEqual({ kind: "other" });
  });
});

describe("quotaState", () => {
  const s = (pending: number, banned_until: string | null = null) => ({
    pending_count: pending,
    max_pending: 5,
    banned_until,
  });

  // FAILURE CAUGHT: an off-by-one in "slots left", a warning at 0-2 that the
  // ticket doesn't ask for, or a ban that shows only the quota text.
  it("says nothing at 0-2, warns at 3 and 4, stops at 5, and a ban wins", () => {
    expect(quotaState(s(2))).toEqual({ kind: "ok" });
    expect(quotaState(s(3))).toEqual({ kind: "approaching", pending: 3, left: 2 });
    expect(quotaState(s(4))).toEqual({ kind: "approaching", pending: 4, left: 1 });
    expect(quotaState(s(5))).toEqual({ kind: "full", max: 5 });
    expect(quotaState(s(5, "2026-12-12T10:00:00Z"))).toEqual({
      kind: "banned",
      bannedUntil: "2026-12-12T10:00:00Z",
    });
  });
});

describe("parsePrice", () => {
  // FAILURE CAUGHT: sending a price the backend 422s without naming the field
  // (apiFetch drops FastAPI's own 422 body), so the SP sees no reason.
  it("accepts what the backend accepts and nothing else", () => {
    expect(parsePrice("649.50")).toBe(649.5);
    expect(parsePrice(" 499 ")).toBe(499);
    expect(parsePrice("0")).toBeNull();
    expect(parsePrice("-5")).toBeNull();
    expect(parsePrice("1.999")).toBeNull();
    expect(parsePrice("100000000")).toBeNull();
    expect(parsePrice("abc")).toBeNull();
  });
});

describe("request draft storage", () => {
  // FAILURE CAUGHT: a malformed or older-shape draft crashing the flow or
  // posting a unit the server refuses.
  it("drops a malformed draft instead of trusting it", () => {
    window.sessionStorage.setItem(
      "requestService.draft.sp-9",
      JSON.stringify({ categoryId: 1, name: "x", description: "", price: "", unit: "PER_DAY" }),
    );
    expect(readRequestDraft("sp-9")).toBeNull();
    window.sessionStorage.setItem("requestService.draft.sp-9", "{not json");
    expect(readRequestDraft("sp-9")).toBeNull();
  });

  // FAILURE CAUGHT: an emptied form leaving a stale entry behind.
  it("writing an empty draft removes it", () => {
    writeRequestDraft("sp-9", {
      categoryId: "c",
      name: "n",
      description: "",
      price: "",
      unit: "PER_VISIT",
    });
    expect(readRequestDraft("sp-9")?.name).toBe("n");
    writeRequestDraft("sp-9", {
      categoryId: null,
      name: "",
      description: "",
      price: "",
      unit: "PER_VISIT",
    });
    expect(window.sessionStorage.getItem("requestService.draft.sp-9")).toBeNull();
  });
});
