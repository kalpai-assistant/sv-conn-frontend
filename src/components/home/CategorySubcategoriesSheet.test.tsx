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

const h = vi.hoisted(() => ({ categories: [] as unknown[] }));

vi.mock("@/hooks/useApi", () => ({
  useCategories: () => ({
    data: h.categories,
    isLoading: false,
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
});
