/**
 * "Services I offer" by top-level category (SVC-540).
 *
 * The grid shows only the seven top-level categories, on Home's tile (SVC-529),
 * with a badge that counts the subscriptions in the whole subtree. Inside one,
 * the services attached directly to it come first with no header, then one
 * headed group per sub-category. Search stays global, captioned
 * "{sub-category} · {top-level}".
 *
 * As in ServicesPicker.pricing.test.tsx, the real subscription and pricing
 * hooks run; only `apiFetch` is faked.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Category, Service } from "@/lib/mock-data";

const apiFetch = vi.fn();
vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  apiFetch: (...args: unknown[]) => apiFetch(...args),
}));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }) }));

const cat = (
  id: string,
  name: string,
  slug: string,
  sortOrder: number,
  parentId: string | null,
): Category => ({ id, name, slug, sortOrder, parentId });

// Beta's seven top-level categories, served out of order, mixed with the
// sub-categories: Bathroom (sort 1) before Kitchen (sort 0), an empty Pest
// Control, and a grandchild under Bathroom so the walk to the root is tested.
const CATEGORIES: Category[] = [
  cat("r-misc", "Miscellaneous", "miscellaneous", 6, null),
  cat("k-bath", "Bathroom Cleaning", "bathroom-cleaning", 1, "r-clean"),
  cat("r-clean", "Cleaning & Pest Control", "cleaning-pest-control", 2, null),
  cat("r-salonw", "Salon & Spa for Women", "salon-spa-women", 0, null),
  cat("k-kitchen", "Kitchen Cleaning", "kitchen-cleaning", 0, "r-clean"),
  cat("r-ac", "AC & Appliance Repair", "ac-appliance-repair", 3, null),
  cat("k-pest", "Pest Control", "pest-control", 2, "r-clean"),
  cat("k-bath-deep", "Bathroom Deep Care", "bathroom-deep-care", 0, "k-bath"),
  cat("r-salonm", "Salon & Massage for Men", "salon-massage-men", 1, null),
  cat("a-split", "Split AC", "split-ac", 0, "r-ac"),
  cat("r-elec", "Electrician, Plumber & Carpenter", "electrician-plumber-carpenter", 4, null),
  cat("r-paint", "Painting & Home Improvement", "painting-home-improvement", 5, null),
];

const svc = (id: string, name: string, categoryId: string, price = 499): Service =>
  ({
    id,
    name,
    categoryId,
    categoryName: CATEGORIES.find((c) => c.id === categoryId)!.name,
    price,
    payout: 300,
    variants: [],
  }) as unknown as Service;

const SERVICES = [
  // Direct on the top level (the Miscellaneous case). Price 0: no subtitle.
  svc("s-sofa", "Sofa shampoo", "r-clean", 0),
  svc("s-tile", "Tile scrubbing", "k-bath"),
  svc("s-grout", "Grout sealing", "k-bath-deep"),
  svc("s-chimney", "Chimney cleaning", "k-kitchen"),
  svc("s-gas", "Split AC gas refill", "a-split"),
];

vi.mock("@/hooks/useApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/hooks/useApi")>()),
  useServices: () => ({ data: SERVICES, isLoading: false, isError: false, refetch: vi.fn() }),
  useCategories: () => ({
    data: CATEGORIES,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
}));

import { ServicesPicker } from "@/components/provider/ServicesPicker";

const SUBSCRIBED = ["s-tile", "s-grout", "s-chimney", "s-gas"];

beforeEach(() => {
  apiFetch.mockReset();
  apiFetch.mockImplementation((path: string) => {
    if (path === "/providers/me/services") {
      return Promise.resolve(
        SUBSCRIBED.map((id) => ({ id: `ps-${id}`, provider_id: "sp", service_id: id })),
      );
    }
    if (path === "/providers/me/pricing") return Promise.resolve({ services: [] });
    return Promise.resolve({});
  });
  Element.prototype.scrollIntoView = vi.fn();
});

function renderPicker(props: Parameters<typeof ServicesPicker>[0] = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ServicesPicker {...props} />
    </QueryClientProvider>,
  );
}

const tile = (name: string) => screen.findByRole("button", { name: new RegExp(`^${name}`) });

async function openCleaning() {
  fireEvent.click(await tile("Cleaning & Pest Control"));
  await screen.findByText("Sofa shampoo");
}

/** The service's row button (holds the name and the caption). */
const row = (name: string) => screen.getByText(name).closest("button") as HTMLButtonElement;

const before = (a: Element, b: Element) =>
  Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

describe("ServicesPicker by top-level category (SVC-540)", () => {
  // FAILURE CAUGHT: sub-categories back in the grid next to their parents
  // (the audit's V17), tiles in API order, or the old tinted icon card (an
  // inline categoryColor hex style, rounded-2xl) instead of Home's art tile.
  it("shows only the top-level categories, in sortOrder, on the art tile", async () => {
    const { container } = renderPicker();
    await tile("Salon & Spa for Women");
    const tiles = screen.getAllByRole("button");
    expect(tiles.map((b) => b.textContent!.replace(/(\d+), \1 selected$/, ""))).toEqual([
      "Salon & Spa for Women",
      "Salon & Massage for Men",
      "Cleaning & Pest Control",
      "AC & Appliance Repair",
      "Electrician, Plumber & Carpenter",
      "Painting & Home Improvement",
      "Miscellaneous",
    ]);
    for (const b of tiles) {
      const img = b.querySelector("img");
      expect(img).toHaveAttribute("alt", "");
      expect(img!.parentElement!.className).toMatch(/aspect-square/);
      expect(img!.parentElement!.className).toMatch(/bg-accent/);
    }
    expect(container.querySelector("[style]")).toBeNull();
    expect(container.innerHTML).not.toMatch(/rounded-2xl/);
  });

  // FAILURE CAUGHT: the count still keyed by each service's own category, so
  // a top-level tile reads 0 (no badge) when every subscription sits in a
  // sub-category, or misses the grandchild's.
  it("badges a tile with the subscriptions of its whole subtree", async () => {
    renderPicker();
    // Tile scrubbing + Grout sealing (grandchild) + Chimney cleaning.
    expect(within(await tile("Cleaning & Pest Control")).getByText("3")).toBeInTheDocument();
    expect(within(await tile("AC & Appliance Repair")).getByText("1")).toBeInTheDocument();
    expect((await tile("Miscellaneous")).textContent).toBe("Miscellaneous");
  });

  // FAILURE CAUGHT: a screen reader saying "Cleaning & Pest Control 3", a
  // number with no meaning, or the count said twice (SVC-555).
  it("names a tile with its count in words, and only when it has one", async () => {
    renderPicker();
    const counted = await tile("Cleaning & Pest Control");
    expect(counted).toHaveAccessibleName("Cleaning & Pest Control, 3 selected");
    expect(await tile("Miscellaneous")).toHaveAccessibleName("Miscellaneous");
  });

  // FAILURE CAUGHT: a flat list (only the services attached to the top level,
  // or all mixed), groups out of sortOrder, a header for an empty
  // sub-category, direct services under a header, or a group header bigger
  // than the category's own title.
  it("lists direct services first, then one header per non-empty sub-category", async () => {
    renderPicker();
    await openCleaning();

    const title = screen.getByRole("heading", { level: 3, name: "Cleaning & Pest Control" });
    expect(title.className).toMatch(/\btext-base\b/);
    expect(title.className).toMatch(/\bfont-semibold\b/);

    const groups = screen.getAllByRole("heading", { level: 4 });
    expect(groups.map((h) => h.textContent)).toEqual(["Kitchen Cleaning", "Bathroom Cleaning"]);
    for (const h of groups) {
      expect(h.className).toMatch(/\btext-base\b/);
      expect(h.className).toMatch(/\bfont-semibold\b/);
    }
    const [kitchen, bathroom] = groups;

    expect(before(row("Sofa shampoo"), kitchen)).toBe(true);
    expect(before(kitchen, row("Chimney cleaning"))).toBe(true);
    expect(before(row("Chimney cleaning"), bathroom)).toBe(true);
    expect(before(bathroom, row("Tile scrubbing"))).toBe(true);
    expect(before(bathroom, row("Grout sealing"))).toBe(true);
    expect(screen.queryByRole("heading", { name: "Pest Control" })).toBeNull();
    expect(screen.queryByText("Split AC gas refill")).toBeNull();
  });

  // FAILURE CAUGHT: the extracted row loses its tap, its aria-pressed, or calls
  // the toggle with the wrong service: subscribing must work exactly as before
  // from inside a group.
  it("subscribes and unsubscribes from inside the groups", async () => {
    renderPicker();
    await openCleaning();

    expect(row("Sofa shampoo")).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(row("Sofa shampoo"));
    await waitFor(() =>
      expect(apiFetch).toHaveBeenCalledWith("/providers/me/services", {
        method: "POST",
        body: JSON.stringify({ service_id: "s-sofa" }),
      }),
    );

    expect(row("Chimney cleaning")).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(row("Chimney cleaning"));
    await waitFor(() =>
      expect(apiFetch).toHaveBeenCalledWith("/providers/me/services/s-chimney", {
        method: "DELETE",
      }),
    );
  });

  // FAILURE CAUGHT: search still captioned with the service's own category
  // only, so "Bathroom Cleaning" doesn't say which tile it lives under; or
  // the two names reversed; or a direct service captioned "X · X".
  it("captions search results 'sub-category · top-level', or the top level alone", async () => {
    renderPicker();
    await tile("Miscellaneous");
    fireEvent.change(screen.getByRole("textbox", { name: "Search services" }), {
      target: { value: "s" },
    });

    expect(
      within(row("Tile scrubbing")).getByText(
        "Bathroom Cleaning · Cleaning & Pest Control · Set your prices",
      ),
    ).toBeInTheDocument();
    expect(within(row("Sofa shampoo")).getByText("Cleaning & Pest Control")).toBeInTheDocument();
  });

  // FAILURE CAUGHT: a "variant_added" push for a service in a sub-category
  // (SVC-487) opens the picker on the sub-category id, which no tile shows,
  // instead of its top-level category with the panel open.
  it("deep-opens a sub-category service inside its top-level category", async () => {
    renderPicker({ openPricingFor: "s-grout", onPricingHandled: vi.fn() });

    await screen.findByText("Grout sealing");
    expect(
      screen.getByRole("heading", { level: 3, name: "Cleaning & Pest Control" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Sofa shampoo")).toBeInTheDocument();
    const card = screen.getByText("Grout sealing").closest("li")!;
    expect(within(card).getByRole("button", { name: "Prices" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });
});
