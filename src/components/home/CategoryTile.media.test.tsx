/**
 * SVC-544: the picture on a category tile (Home's grid and the SP picker).
 * An uploaded cover wins over the bundled art; only the bundled art gets the
 * `.catalog-art` blend; a cover that fails to load falls back to the icon.
 */
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { CategoryTile } from "@/components/home/CategoryTile";
import type { Media } from "@/lib/mock-data";

const PHOTO: Media = {
  id: "m1",
  kind: "image",
  url: "https://cdn.test/cleaning.webp",
  posterUrl: null,
  altText: "A clean kitchen",
  width: 800,
  height: 800,
};

const img = () => screen.getByRole("button").querySelector("img");

describe("CategoryTile cover", () => {
  // FAILURE CAUGHT: the `// E4-3` hook never wired, so a category photo
  // uploaded in admin never replaces the bundled art.
  it("an uploaded cover wins over the bundled art, without .catalog-art", () => {
    render(
      <CategoryTile
        name="Cleaning"
        slug="cleaning-pest-control"
        media={[PHOTO]}
        onClick={vi.fn()}
      />,
    );
    expect(img()).toHaveAttribute("src", PHOTO.url);
    expect(img()).not.toHaveClass("catalog-art");
    // The name under the art labels the button; the picture stays silent.
    expect(img()).toHaveAttribute("alt", "");
  });

  // FAILURE CAUGHT: the white-backed bundled art glaring on the dark page
  // (V12) because the tile's <img> lost the class.
  it("bundled art (no media, or no field at all) carries .catalog-art", () => {
    const { unmount } = render(
      <CategoryTile name="Cleaning" slug="cleaning-pest-control" media={[]} onClick={vi.fn()} />,
    );
    expect(img()).toHaveAttribute("src", "/images/categories/cleaning-pest-control.webp");
    expect(img()).toHaveClass("catalog-art");
    unmount();
    render(<CategoryTile name="Cleaning" slug="cleaning-pest-control" onClick={vi.fn()} />);
    expect(img()).toHaveClass("catalog-art");
  });

  // FAILURE CAUGHT: a 404 cover leaving a broken-image glyph on the tile.
  it("a cover that fails to load shows the category icon", () => {
    render(
      <CategoryTile
        name="Cleaning"
        slug="cleaning-pest-control"
        media={[PHOTO]}
        onClick={vi.fn()}
      />,
    );
    fireEvent.error(img()!);
    expect(img()).toBeNull();
    expect(screen.getByRole("button").querySelector("svg")).toHaveClass("text-primary");
  });
});
