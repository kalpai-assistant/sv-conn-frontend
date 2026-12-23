/**
 * SVC-536 V7: the one "this tile can't be booked" condition, shared by
 * NotifyMeButton (shows) and QuickAddButton (hides ADD at qty 0).
 *
 * FAILURE CAUGHT: the two controls drifting onto different conditions, so a
 * tile shows both ADD and Notify me, or neither. In particular a tile with no
 * point has no from-prices answer: Notify me has nowhere to save the alert,
 * so ADD must stay.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/useApi", () => ({ useFromPrices: () => ({ data: undefined }) }));
vi.mock("@/hooks/useTilePoint", () => ({ useTilePoint: () => null }));

import { isTileUnbookable } from "@/hooks/useTileState";

const POINT = { lat: 18.53, lng: 73.84 };

describe("isTileUnbookable", () => {
  it.each([
    ["offline", { kind: "offline" } as const],
    ["coming-soon", { kind: "coming-soon" } as const],
  ])("is true for %s with a point", (_k, state) => {
    expect(isTileUnbookable({ point: POINT, state })).toBe(true);
  });

  it("is false for a price", () => {
    expect(isTileUnbookable({ point: POINT, state: { kind: "price", amount: 450 } })).toBe(false);
  });

  it("is false without a point, whatever the state", () => {
    expect(isTileUnbookable({ point: null, state: { kind: "offline" } })).toBe(false);
  });
});
