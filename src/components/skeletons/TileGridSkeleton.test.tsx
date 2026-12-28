import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { TileGridSkeleton } from "@/components/skeletons/TileGridSkeleton";

describe("TileGridSkeleton (SVC-559)", () => {
  // FAILURE CAUGHT: back to six bare squares for everyone. The loaded grid has
  // another count and a label under each tile, so the page jumped ~280 px.
  it.each([7, 3])("draws %i cells, each with a label under its art", (cells) => {
    render(<TileGridSkeleton cells={cells} />);
    const tiles = screen.getAllByTestId("tile-skeleton");
    expect(tiles).toHaveLength(cells);
    for (const tile of tiles) {
      expect(tile.firstElementChild).toHaveClass("aspect-square");
      expect(within(tile).getByTestId("tile-skeleton-label")).toBe(tile.lastElementChild);
    }
  });

  // FAILURE CAUGHT: one radius for both callers. The picker's tiles are
  // rounded-xl, the sub-category sheet's rounded-2xl.
  it("takes the caller's radius", () => {
    const { rerender } = render(<TileGridSkeleton cells={1} />);
    const art = () => screen.getByTestId("tile-skeleton").firstElementChild;
    expect(art()).toHaveClass("rounded-xl");
    rerender(<TileGridSkeleton cells={1} radius="rounded-2xl" />);
    expect(art()).toHaveClass("rounded-2xl");
    expect(art()).not.toHaveClass("rounded-xl");
  });
});
