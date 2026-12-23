/**
 * One service tile's state at the customer's point: the point (useTilePoint),
 * that point's from-prices row, and what the tile says (tilePriceState).
 *
 * TilePrice paints it, SVC-419's tap event reports it and SVC-484's Notify me
 * appears on it, all through this hook, so none of them can disagree with the
 * label the customer sees. `point` is the unrounded tile point; useFromPrices
 * (and the alert PUT) round it with the same `round4`.
 */
import { useFromPrices, useServices, type API_ServiceFromPrice } from "@/hooks/useApi";
import { useTilePoint, type TilePoint } from "@/hooks/useTilePoint";
import { hideComingSoon, tilePriceState, type TilePriceState } from "@/lib/tile-price-state";
import type { Service } from "@/lib/mock-data";

export interface TileState {
  point: TilePoint | null;
  state: TilePriceState;
  /** The from-prices row the state came from (undefined = no data). SVC-496's
   *  option rows read their prices from it, so they share the header's response. */
  row: API_ServiceFromPrice | undefined;
}

export function useTileState(service: Pick<Service, "id" | "price">): TileState {
  const point = useTilePoint();
  const { data } = useFromPrices(point);
  const row = data?.find((r) => r.service_id === service.id);
  return { point, state: tilePriceState(row, service.price), row };
}

/**
 * SVC-536: the tile says "No pros online right now" or "Coming soon" and
 * there is a point to save an alert at. The one condition behind both
 * SVC-484's Notify me (shows) and QuickAddButton's zero-quantity ADD
 * (hides), so a tile never offers both, or neither. No row yet (loading)
 * reads as a price, so ADD doesn't flicker out while from-prices loads.
 */
export function isTileUnbookable(tile: Pick<TileState, "point" | "state">): boolean {
  return tile.point != null && tile.state.kind !== "price";
}

/**
 * SVC-508: a browse list with the Coming soon services left out (see
 * hideComingSoon). The same point and from-prices query as every tile's
 * useTileState, so a hidden service is exactly one whose tile would have said
 * Coming soon, and nothing extra is fetched. `hiding` is true once from-prices
 * data is in, so a caller can tell "nothing here" from "nothing near you".
 */
export function useAvailableServices<S extends Pick<Service, "id" | "price">>(
  services: readonly S[] | undefined,
): { services: S[]; hiding: boolean } {
  const point = useTilePoint();
  const { data } = useFromPrices(point);
  return { services: hideComingSoon(services ?? [], data), hiding: !!data };
}

/** SVC-529: fewer bookable services than this and Home goes sparse. */
const SPARSE_HOME_BELOW = 3;

/**
 * SVC-529: true when fewer than 3 services can be booked at the customer's
 * point. Home then drops Popular and shows the category grid in 3 columns.
 * "Bookable" is isTileUnbookable's opposite, the condition that keeps a
 * tile's ADD, so Home's count matches what the tiles offer. Everything is
 * the cached services and from-prices queries Popular already reads.
 * Normal while services load or fail (Popular shows the skeleton or the
 * Retry), and without a point or from-prices data (every tile reads as a
 * price then).
 */
export function useSparseHome(): boolean {
  const { data: services, isLoading, isError } = useServices();
  const point = useTilePoint();
  const { data: rows } = useFromPrices(point);
  if (isLoading || isError || !services) return false;
  const byId = new Map((rows ?? []).map((r) => [r.service_id, r]));
  let bookable = 0;
  for (const s of services) {
    const state = tilePriceState(byId.get(s.id), s.price);
    if (!isTileUnbookable({ point, state }) && ++bookable >= SPARSE_HOME_BELOW) return false;
  }
  return true;
}
