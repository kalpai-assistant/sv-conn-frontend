/**
 * SVC-529: Home's category picker is a 4-column, image-first grid of every
 * top-level category, with the name under the art (never on it), and a
 * 3-column `text-sm` variant for a sparse Home.
 *
 * The data hook and the sheet context are faked; the image map is real, so
 * the tiles get the same art as on the device.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { Category } from "@/lib/mock-data";

type Query = {
  data: Category[] | undefined;
  isLoading: boolean;
  isError: boolean;
  refetch: ReturnType<typeof vi.fn>;
};

let query: Query;
const openCategory = vi.fn();

vi.mock("@/hooks/useApi", () => ({ useCategories: () => query }));
vi.mock("@/lib/category-sheet-context", () => ({
  useCategorySheet: () => ({ openCategory, closeCategory: vi.fn(), openCategoryId: null }),
}));

import { CategoryGrid } from "@/components/home/CategoryGrid";

const cat = (
  id: string,
  name: string,
  slug: string,
  sortOrder: number,
  parentId: string | null = null,
): Category => ({
  id,
  name,
  slug,
  sortOrder,
  parentId,
});

// Beta's seven L1s (12-23), served out of order, plus an L2 that must not show.
const BETA = [
  cat("c4", "Electrician, Plumber & Carpenter", "electrician-plumber-carpenter", 4),
  cat("c0", "Salon & Spa for Women", "salon-spa-women", 0),
  cat("c6", "Miscellaneous", "miscellaneous", 6),
  cat("l2", "Bathroom Cleaning", "bathroom-cleaning", 0, "c2"),
  cat("c2", "Cleaning & Pest Control", "cleaning-pest-control", 2),
  cat("c1", "Salon & Massage for Men", "salon-massage-men", 1),
  cat("c5", "Painting & Home Improvement", "painting-home-improvement", 5),
  cat("c3", "AC & Appliance Repair", "ac-appliance-repair", 3),
];

const tiles = () => screen.queryAllByRole("button");

beforeEach(() => {
  openCategory.mockReset();
  query = { data: BETA, isLoading: false, isError: false, refetch: vi.fn() };
});

describe("CategoryGrid", () => {
  // FAILURE CAUGHT: the rail's missing sort (tiles in API order), or L2
  // sub-categories leaking onto Home.
  it("shows the top-level categories only, in sortOrder", () => {
    render(<CategoryGrid />);
    expect(tiles().map((b) => b.textContent)).toEqual([
      "Salon & Spa for Women",
      "Salon & Massage for Men",
      "Cleaning & Pest Control",
      "AC & Appliance Repair",
      "Electrician, Plumber & Carpenter",
      "Painting & Home Improvement",
      "Miscellaneous",
    ]);
  });

  // FAILURE CAUGHT: the label laid over the art again (absolute span on a
  // gradient, as on the rail), or the image becoming the button's name.
  it("puts the name below the art, never over it", () => {
    render(<CategoryGrid />);
    const tile = screen.getByRole("button", { name: "Miscellaneous" });
    const img = tile.querySelector("img");
    expect(img).not.toBeNull();
    expect(img).toHaveAttribute("alt", "");
    const square = img!.parentElement!;
    expect(square.className).toContain("aspect-square");
    const label = within(tile).getByText("Miscellaneous");
    expect(square.contains(label)).toBe(false);
    // The label comes after the square, not inside or above it.
    expect(square.compareDocumentPosition(label) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(label.className).not.toMatch(/\babsolute\b/);
    expect(tile.innerHTML).not.toMatch(/gradient/);
  });

  // FAILURE CAUGHT: long names clamped or cut (a name must be readable in
  // full, SVC-533 rule), e.g. the ticket's `line-clamp-2` on a 68 px tile.
  it("never clamps or truncates a name", () => {
    render(<CategoryGrid />);
    const label = within(
      screen.getByRole("button", { name: "Electrician, Plumber & Carpenter" }),
    ).getByText("Electrician, Plumber & Carpenter");
    expect(label.className).not.toMatch(/line-clamp|truncate/);
    expect(label.className).toContain("hyphens-auto");
  });

  // FAILURE CAUGHT: tapping passes the category instead of its id (the
  // ticket's `openCategory(category)`), or navigates instead of opening the
  // sub-category sheet.
  it("opens the sub-category sheet with the category id", () => {
    render(<CategoryGrid />);
    fireEvent.click(screen.getByRole("button", { name: "Cleaning & Pest Control" }));
    expect(openCategory).toHaveBeenCalledExactlyOnceWith("c2");
  });

  // FAILURE CAUGHT: a category with no bundled art renders a broken <img>,
  // or the old white icon on a solid tint.
  it("falls back to the category icon in primary when there's no art", () => {
    query.data = [cat("n1", "Pet Care", "pet-care", 0)];
    render(<CategoryGrid />);
    const tile = screen.getByRole("button", { name: "Pet Care" });
    expect(tile.querySelector("img")).toBeNull();
    const icon = tile.querySelector("svg");
    expect(icon).not.toBeNull();
    expect(icon!.getAttribute("class")).toContain("text-primary");
    expect(icon).toHaveAttribute("aria-hidden", "true");
  });

  // FAILURE CAUGHT: the rail's 4-tile skeleton kept, so the grid jumps from
  // one row to two when data lands; or skeletons silent to screen readers.
  it("shows 8 skeleton squares in a loading region", () => {
    query = { ...query, data: undefined, isLoading: true };
    render(<CategoryGrid />);
    const region = screen.getByRole("status");
    expect(region.querySelectorAll(".aspect-square")).toHaveLength(8);
    expect(tiles()).toHaveLength(0);
  });

  // FAILURE CAUGHT: the error check moved after the empty check, so a failed
  // load renders nothing and the picker silently vanishes.
  it("shows the error state with a retry on failure", () => {
    query = { ...query, data: undefined, isError: true };
    render(<CategoryGrid />);
    expect(screen.getByText("Couldn't load categories.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(query.refetch).toHaveBeenCalledTimes(1);
  });

  // FAILURE CAUGHT: an empty grid shell (padding, gap) left on Home when the
  // catalogue has no top-level categories.
  it("renders nothing when there are no top-level categories", () => {
    query.data = [cat("l2", "Bathroom Cleaning", "bathroom-cleaning", 0, "c2")];
    const { container } = render(<CategoryGrid />);
    expect(container).toBeEmptyDOMElement();
  });

  // FAILURE CAUGHT: the sparse variant not applied (or inverted): a sparse
  // Home keeps 4 small columns, or every Home gets 3.
  it("uses 4 columns with text-xs names, and 3 columns with text-sm when sparse", () => {
    const { container, rerender } = render(<CategoryGrid />);
    const grid = () => container.firstElementChild as HTMLElement;
    const label = () =>
      within(screen.getByRole("button", { name: "Miscellaneous" })).getByText("Miscellaneous");
    expect(grid().className).toContain("grid-cols-4");
    expect(label().className).toContain("text-xs");

    rerender(<CategoryGrid sparse />);
    expect(grid().className).toContain("grid-cols-3");
    expect(grid().className).not.toContain("grid-cols-4");
    expect(label().className).toContain("text-sm");
    expect(label().className).not.toContain("text-xs");
  });

  // FAILURE CAUGHT: extracting the tile into CategoryTile (SVC-540) changes
  // Home: a class dropped or added, an extra wrapper, a `relative` or an empty
  // badge node on a tile that has no badge. Captured before the extraction.
  // One tile with art and one with the icon fallback, in both column modes.
  // The image src is a plain public path, so the snapshot holds on any machine.
  it("keeps its markup through the CategoryTile extraction", () => {
    query.data = [
      cat("c6", "Miscellaneous", "miscellaneous", 0),
      cat("n1", "Pet Care", "pet-care", 1),
    ];
    const { container, rerender } = render(<CategoryGrid />);
    // The soft-hyphen marker (SVC-529 F1) is normalised: its real class,
    // written out here, would be scanned by Tailwind into a junk CSS rule.
    const html = () =>
      container.innerHTML.replace(/ class="before:content-[^"]*"/g, ' class="(soft-hyphen)"');
    const normal = html();
    rerender(<CategoryGrid sparse />);
    expect({ normal, sparse: html() }).toMatchInlineSnapshot(`
      {
        "normal": "<div class="grid grid-cols-4 items-start gap-3 px-4 pb-4"><button type="button" class="pressable flex min-w-0 flex-col items-center rounded-xl text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><span class="flex aspect-square w-full items-center justify-center overflow-hidden rounded-xl bg-accent"><img alt="" class="h-full w-full object-cover catalog-art" loading="eager" decoding="async" src="/images/categories/miscellaneous.webp"></span><span class="mt-1.5 w-full font-medium text-foreground break-words hyphens-auto text-xs">Miscel<span aria-hidden="true" data-shy="" class="(soft-hyphen)"></span>laneous</span></button><button type="button" class="pressable flex min-w-0 flex-col items-center rounded-xl text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><span class="flex aspect-square w-full items-center justify-center overflow-hidden rounded-xl bg-accent"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-sparkles h-7 w-7 text-primary" aria-hidden="true"><path d="M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z"></path><path d="M20 2v4"></path><path d="M22 4h-4"></path><circle cx="4" cy="20" r="2"></circle></svg></span><span class="mt-1.5 w-full font-medium text-foreground break-words hyphens-auto text-xs">Pet Care</span></button></div>",
        "sparse": "<div class="grid grid-cols-3 items-start gap-3 px-4 pb-4"><button type="button" class="pressable flex min-w-0 flex-col items-center rounded-xl text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><span class="flex aspect-square w-full items-center justify-center overflow-hidden rounded-xl bg-accent"><img alt="" class="h-full w-full object-cover catalog-art" loading="eager" decoding="async" src="/images/categories/miscellaneous.webp"></span><span class="mt-1.5 w-full font-medium text-foreground break-words hyphens-auto text-sm">Miscel<span aria-hidden="true" data-shy="" class="(soft-hyphen)"></span>laneous</span></button><button type="button" class="pressable flex min-w-0 flex-col items-center rounded-xl text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><span class="flex aspect-square w-full items-center justify-center overflow-hidden rounded-xl bg-accent"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-sparkles h-7 w-7 text-primary" aria-hidden="true"><path d="M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594z"></path><path d="M20 2v4"></path><path d="M22 4h-4"></path><circle cx="4" cy="20" r="2"></circle></svg></span><span class="mt-1.5 w-full font-medium text-foreground break-words hyphens-auto text-sm">Pet Care</span></button></div>",
      }
    `);
  });
});
