/**
 * SVC-529: Home goes sparse (no Popular, 3-column grid) when fewer than 3
 * services can be booked at the customer's point. "Bookable" is SVC-536's
 * isTileUnbookable, the same condition that hides ADD and shows Notify me,
 * so Home's count can't disagree with the tiles. The real useSparseHome,
 * tilePriceState and isTileUnbookable run; only the data hooks are faked.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";

type Row = { service_id: string; from_price: number | null; served: boolean };
type Svc = { id: string; price: number };

let services: { data: Svc[] | undefined; isLoading: boolean; isError: boolean };
let fromPrices: Row[] | undefined;
let point: { lat: number; lng: number } | null;

vi.mock("@/hooks/useApi", () => ({
  useServices: () => services,
  useFromPrices: () => ({ data: fromPrices }),
}));
vi.mock("@/hooks/useTilePoint", () => ({ useTilePoint: () => point }));

import { useSparseHome } from "@/hooks/useTileState";

const svc = (n: number): Svc => ({ id: `s${n}`, price: 499 });
const priced = (id: string): Row => ({ service_id: id, from_price: 450, served: true });
const offline = (id: string): Row => ({ service_id: id, from_price: null, served: true });
const comingSoon = (id: string): Row => ({ service_id: id, from_price: null, served: false });
const sparse = () => renderHook(() => useSparseHome()).result.current;

beforeEach(() => {
  services = { data: [1, 2, 3, 4, 5].map(svc), isLoading: false, isError: false };
  point = { lat: 18.53, lng: 73.84 };
  fromPrices = undefined;
});

describe("useSparseHome", () => {
  // FAILURE CAUGHT: offline ("No pros online right now") or Coming soon
  // services counted as bookable, so a customer who can book only 2 things
  // still gets the full Home with a Popular rail of tiles saying Notify me.
  it("is sparse with 2 priced services when the rest are offline or Coming soon", () => {
    fromPrices = [priced("s1"), priced("s2"), offline("s3"), offline("s4"), comingSoon("s5")];
    expect(sparse()).toBe(true);
  });

  // FAILURE CAUGHT: an off-by-one (`<= 3`) collapsing Home at exactly 3.
  it("is normal with 3 priced services", () => {
    fromPrices = [priced("s1"), priced("s2"), priced("s3"), offline("s4"), offline("s5")];
    expect(sparse()).toBe(false);
  });

  // FAILURE CAUGHT: Home collapsing before from-prices answers (loading or
  // failed), which would hide Popular from everyone on a slow network.
  it("is normal without from-prices data", () => {
    expect(sparse()).toBe(false);
  });

  // FAILURE CAUGHT: a re-derived "bookable" that ignores the point: with no
  // address there is nothing to compare, and the tiles keep ADD.
  it("is normal without a point, even with offline rows", () => {
    point = null;
    fromPrices = [offline("s1"), offline("s2"), offline("s3"), offline("s4"), offline("s5")];
    expect(sparse()).toBe(false);
  });

  // FAILURE CAUGHT: Home collapsing while services load (data undefined
  // reads as 0 bookable), so every customer sees the 3-column flash.
  it("is normal while services load", () => {
    services = { data: undefined, isLoading: true, isError: false };
    fromPrices = [];
    expect(sparse()).toBe(false);
  });

  // FAILURE CAUGHT: a services error hiding Popular, which is where the
  // error and its Retry are shown.
  it("is normal when services fail", () => {
    services = { data: undefined, isLoading: false, isError: true };
    fromPrices = [];
    expect(sparse()).toBe(false);
  });
});
