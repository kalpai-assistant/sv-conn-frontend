/**
 * SVC-516: "Set your price" on an Approved service request deep-opens
 * /provider/profile?pricing=<created_service_id>. When the app has been open a
 * while, React Query already holds `["services"]` and `["providerServices"]`
 * from BEFORE the approval, so they report `isLoading: false` immediately while
 * a background refetch (which does contain the new service) runs.
 *
 * Kept apart from ServicesPicker.deepOpen.test.tsx on purpose: that file mocks
 * useServices/useCategories at module level, so a refetch can't happen there.
 * Here every hook is real and only `apiFetch` is faked.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { mapCategory, mapService, type API_SpPricingResponse } from "@/hooks/useApi";

type ApiService = Parameters<typeof mapService>[0];

const apiFetch = vi.fn();
vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  apiFetch: (...args: unknown[]) => apiFetch(...args),
}));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }) }));

import { ServicesPicker } from "@/components/provider/ServicesPicker";

const apiCategory = (id: string, name: string, slug: string, sortOrder: number) => ({
  id,
  name,
  slug,
  sort_order: sortOrder,
  parent_id: null,
  icon_key: null,
  icon_url: null,
  description: null,
});
const CATS = [
  apiCategory("c1", "AC Repair", "ac-repair", 1),
  apiCategory("c2", "Plumber", "plumber", 2),
];
const apiService = (id: string, name: string, categoryId: string) => ({
  id,
  name,
  category_id: categoryId,
  description: "",
  base_price: 300,
  duration_minutes: 60,
  price_unit: "PER_VISIT",
  is_active: true,
  variants: [],
});
// What the app cached before the admin approved the request...
const BEFORE_APPROVAL = [
  apiService("s1", "AC gas charging", "c1"),
  apiService("s2", "Tap repair", "c2"),
];
// ...and what the server returns after it: the approval created "s-new".
const AFTER_APPROVAL = [...BEFORE_APPROVAL, apiService("s-new", "Kitchen sink unclog", "c2")];

const PRICING: API_SpPricingResponse = {
  services: [
    {
      service_id: "s-new",
      service_name: "Kitchen sink unclog",
      price_unit: "PER_VISIT",
      variants: [
        {
          variant_id: "v1",
          label: "Standard",
          platform_price: 300,
          price_unit: "PER_VISIT",
          recommended_range: null,
          price_amount: null,
          is_active: null,
          outside_recommended_range: false,
          take_home: null,
          commission_pct: 30,
          gst_pct: 18,
          upcoming_commission: null,
        },
      ],
    },
  ],
};

// Resolves on a later tick, like the network: the cached lists render first.
const later = <T,>(value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(value), 30));

beforeEach(() => {
  apiFetch.mockReset();
  apiFetch.mockImplementation((path: string) => {
    if (path === "/categories") return later(CATS);
    if (path === "/services") return later(AFTER_APPROVAL);
    if (path === "/providers/me/services")
      return later(
        ["s1", "s-new"].map((id) => ({ id: `ps-${id}`, provider_id: "sp", service_id: id })),
      );
    if (path === "/providers/me/pricing") return later(PRICING);
    return Promise.reject(new Error(`unexpected ${path}`));
  });
  Element.prototype.scrollIntoView = vi.fn();
});

/** A client holding the lists as they were before the approval. */
function warmClient() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const cats = CATS.map(mapCategory);
  client.setQueryData(["categories"], cats);
  client.setQueryData(
    ["services", undefined],
    BEFORE_APPROVAL.map((s) => mapService(s as unknown as ApiService, cats)),
  );
  client.setQueryData(["providerServices"], ["s1"]);
  return client;
}

function renderPicker(client: QueryClient, openPricingFor: string) {
  const onPricingHandled = vi.fn();
  render(
    <QueryClientProvider client={client}>
      <ServicesPicker openPricingFor={openPricingFor} onPricingHandled={onPricingHandled} />
    </QueryClientProvider>,
  );
  return onPricingHandled;
}

describe("ServicesPicker deep-open with a warm cache (SVC-516)", () => {
  it("opens the just-approved service's Prices once the refetch brings it", async () => {
    // FAILURE CAUGHT: the deep-open effect decides as soon as isLoading is
    // false, finds the id missing from the stale cached lists, marks the
    // request handled and clears ?pricing= — so the refetch that contains the
    // service lands too late and the first "Set your price" tap does nothing.
    const onPricingHandled = renderPicker(warmClient(), "s-new");

    expect(await screen.findByText("Standard", {}, { timeout: 2000 })).toBeVisible();
    expect(screen.getByText("Kitchen sink unclog")).toBeVisible();
    expect(onPricingHandled).toHaveBeenCalledTimes(1);
  });

  it("clears an id the refetch still lacks once fetching settles", async () => {
    // FAILURE CAUGHT: a fix that waits for the service without bounding the
    // wait by isFetching never calls onPricingHandled, so ?pricing= sticks and
    // a later tap for the same id can't re-trigger the deep-open.
    const onPricingHandled = renderPicker(warmClient(), "s-unknown");

    await waitFor(() => expect(onPricingHandled).toHaveBeenCalledTimes(1), { timeout: 2000 });
    expect(screen.queryByText("Standard")).toBeNull();
  });
});
