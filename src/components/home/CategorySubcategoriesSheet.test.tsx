/**
 * SVC-536: the sub-category sheet's tiles and empty state.
 *
 * FAILURE CAUGHT:
 * - V11: the label going back on top of the photo behind a black gradient,
 *   where busy art makes it hard to read; it sits under the art, clamped to
 *   two lines, the same place as on a tile without a photo;
 * - V10: the empty state's wrapper padding its top again on top of
 *   EmptyState's own pt-8, doubling the gap under the sheet title.
 */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const h = vi.hoisted(() => ({ categories: [] as unknown[], loading: false }));

vi.mock("@/hooks/useApi", () => ({
  useCategories: () => ({
    data: h.loading ? undefined : h.categories,
    isLoading: h.loading,
    isError: false,
    refetch: vi.fn(),
  }),
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, className }: { children: React.ReactNode; className?: string }) => (
    <a className={className}>{children}</a>
  ),
}));
vi.mock("@/hooks/useLockBodyScroll", () => ({ useLockBodyScroll: vi.fn() }));

import { CategorySubcategoriesSheet } from "@/components/home/CategorySubcategoriesSheet";

const cat = (id: string, slug: string, name: string, parentId: string | null, sortOrder = 0) => ({
  id,
  slug,
  name,
  parentId,
  sortOrder,
  iconKey: null,
});

describe("CategorySubcategoriesSheet", () => {
  // FAILURE CAUGHT (SVC-559): the sheet's placeholder taking the picker's
  // seven rounded-xl cells: three rows that collapse to one, and corners that
  // change, when the two to four real tiles arrive.
  it("loads as one row in the shape of its own tiles", () => {
    h.loading = true;
    try {
      render(<CategorySubcategoriesSheet categoryId="p" onClose={vi.fn()} />);
      const cells = screen.getAllByTestId("tile-skeleton");
      expect(cells).toHaveLength(3);
      for (const cell of cells) expect(cell.firstElementChild).toHaveClass("rounded-2xl");
    } finally {
      h.loading = false;
    }
  });

  it("puts a photo tile's label under the photo, with no overlay", () => {
    // "cleaning" has a bundled photo; "zz-no-photo" doesn't.
    h.categories = [
      cat("p", "home", "Home", null),
      cat("a", "cleaning", "Cleaning", "p", 1),
      cat("b", "zz-no-photo", "Odd jobs", "p", 2),
    ];
    const { container } = render(<CategorySubcategoriesSheet categoryId="p" onClose={vi.fn()} />);

    const label = screen.getByText("Cleaning");
    expect(label.className.split(/\s+/)).toEqual(
      expect.arrayContaining(["mt-1.5", "text-xs", "font-medium", "text-center", "line-clamp-2"]),
    );
    expect(label.className).not.toMatch(/\babsolute\b|text-white/);
    expect(label.closest("a")?.querySelector("img")).not.toBeNull();
    expect(container.ownerDocument.querySelector("[class*='bg-gradient-to-t']")).toBeNull();
  });

  it("doesn't double the empty state's top gap", () => {
    h.categories = [cat("p", "home", "Home", null)];
    render(<CategorySubcategoriesSheet categoryId="p" onClose={vi.fn()} />);

    const wrapper = screen.getByRole("region").parentElement!;
    expect(wrapper.className.split(/\s+/)).toContain("pb-8");
    expect(wrapper.className.split(/\s+/)).not.toContain("py-8");
  });

  // FAILURE CAUGHT (SVC-544 Do 6): the sheet still reading only the bundled
  // art, so a sub-category photo uploaded in admin never shows; or the
  // `.catalog-art` blend landing on the upload instead of the art.
  it("shows a sub-category's uploaded cover; only bundled art gets .catalog-art", () => {
    h.categories = [
      cat("p", "home", "Home", null),
      {
        ...cat("a", "cleaning", "Cleaning", "p", 1),
        media: [
          {
            id: "m1",
            kind: "image",
            url: "https://cdn.test/cleaning.webp",
            posterUrl: null,
            altText: null,
            width: 800,
            height: 800,
          },
        ],
      },
      cat("b", "plumber", "Plumber", "p", 2),
    ];
    render(<CategorySubcategoriesSheet categoryId="p" onClose={vi.fn()} />);

    const upload = screen.getByText("Cleaning").closest("a")!.querySelector("img")!;
    expect(upload).toHaveAttribute("src", "https://cdn.test/cleaning.webp");
    expect(upload).not.toHaveClass("catalog-art");
    const art = screen.getByText("Plumber").closest("a")!.querySelector("img")!;
    expect(art).toHaveAttribute("src", "/images/subcategories/plumber.webp");
    expect(art).toHaveClass("catalog-art");
  });
});
