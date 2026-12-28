/**
 * Android back (and the iOS edge swipe, which runs the same stack) in "Services
 * I offer" (SVC-555): an open category closes first, and only then does back
 * leave the screen. The real back stack runs, not a mock.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const { list } = vi.hoisted(() => ({ list: { failed: false } }));

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  apiFetch: (path: string) =>
    path === "/providers/me/services"
      ? Promise.resolve([{ id: "ps-s1", provider_id: "sp", service_id: "s1" }])
      : Promise.resolve({ services: [] }),
}));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }) }));
vi.mock("@/hooks/useApi", async (importOriginal) => {
  const service = (id: string, name: string, categoryId: string, categoryName: string) => ({
    id,
    name,
    categoryId,
    categoryName,
    price: 499,
    payout: 300,
    variants: [],
  });
  const services = [
    service("s1", "AC gas charging", "c1", "AC Repair"),
    service("s2", "Tap repair", "c2", "Plumber"),
  ];
  const categories = [
    { id: "c1", name: "AC Repair", slug: "ac-repair", sortOrder: 1 },
    { id: "c2", name: "Plumber", slug: "plumber", sortOrder: 2 },
  ];
  return {
    ...(await importOriginal<typeof import("@/hooks/useApi")>()),
    // A failed refetch keeps the old data and sets isError, as React Query does.
    useServices: () => ({
      data: services,
      isLoading: false,
      isError: list.failed,
      refetch: vi.fn(),
    }),
    useCategories: () => ({
      data: categories,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    }),
  };
});

import { ServicesPicker } from "@/components/provider/ServicesPicker";
import { pushBackInterceptor, runBackInterceptors } from "@/lib/back-interceptor";

let undo: (() => void)[] = [];

beforeEach(() => {
  list.failed = false;
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  undo.forEach((fn) => fn());
  undo = [];
});

function renderPicker(props: Parameters<typeof ServicesPicker>[0] = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const tree = (p: typeof props) => (
    <QueryClientProvider client={client}>
      <ServicesPicker {...p} />
    </QueryClientProvider>
  );
  const view = render(tree(props));
  return { unmount: view.unmount, rerender: (p: typeof props = props) => view.rerender(tree(p)) };
}

/** One press, as main.mobile.tsx runs it. True = the app's own back stays out. */
function pressBack() {
  let handled = false;
  act(() => {
    handled = runBackInterceptors();
  });
  return handled;
}

const plumberTile = () => screen.queryByRole("button", { name: /^Plumber/ });
const searchBox = () => screen.getByRole("textbox", { name: "Search services" });
const search = (value: string) => fireEvent.change(searchBox(), { target: { value } });

async function openPlumber() {
  fireEvent.click(await screen.findByRole("button", { name: /^Plumber/ }));
  expect(screen.getByRole("heading", { name: "Plumber" })).toBeVisible();
}

describe("back in the services picker", () => {
  // FAILURE CAUGHT: back with a category open leaves the profile (today's
  // bug), or a handler that stays after closing and traps the next press.
  it("closes the open category, then lets the next press through", async () => {
    renderPicker();
    await openPlumber();

    expect(pressBack()).toBe(true);
    expect(plumberTile()).toBeVisible();
    expect(screen.queryByRole("heading", { name: "Plumber" })).toBeNull();

    expect(pressBack()).toBe(false);
  });

  // FAILURE CAUGHT: back swallowed on the grid, where it must leave as before.
  it("is not handled with no category open, searching or not", async () => {
    renderPicker();
    await screen.findByRole("button", { name: /^Plumber/ });
    expect(pressBack()).toBe(false);

    search("tap");
    expect(screen.getByText("Tap repair")).toBeVisible();
    expect(pressBack()).toBe(false);
    expect(searchBox()).toHaveValue("tap");
  });

  // FAILURE CAUGHT: the first press closing the category hidden behind the
  // search results, so nothing on screen changes.
  it("clears a search made inside a category first, then closes the category", async () => {
    renderPicker();
    await openPlumber();
    search("gas");
    expect(screen.getByText("AC gas charging")).toBeVisible();

    expect(pressBack()).toBe(true);
    expect(searchBox()).toHaveValue("");
    expect(screen.getByRole("heading", { name: "Plumber" })).toBeVisible();

    expect(pressBack()).toBe(true);
    expect(plumberTile()).toBeVisible();
    expect(pressBack()).toBe(false);
  });

  // FAILURE CAUGHT: registering again on a keystroke or a re-render, which
  // lifts the picker above a sheet opened over it: back would then close the
  // category behind the sheet.
  it("stays below a sheet opened later, even after the picker re-renders", async () => {
    const { rerender } = renderPicker();
    await openPlumber();
    const sheet = vi.fn(() => true);
    undo.push(pushBackInterceptor(sheet));
    search("t");
    search("");
    rerender();

    expect(pressBack()).toBe(true);
    expect(sheet).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("heading", { name: "Plumber" })).toBeVisible();
  });

  // FAILURE CAUGHT: a handler left behind, eating back on the next screen.
  it("leaves nothing behind when unmounted with a category open", async () => {
    const { unmount } = renderPicker();
    await openPlumber();
    unmount();
    expect(pressBack()).toBe(false);
  });

  // FAILURE CAUGHT: back wired to the tile's tap only, so a category opened by
  // a "variant_added" push still leaves the profile.
  it("closes a category opened by a push too", async () => {
    renderPicker({ openPricingFor: "s1", onPricingHandled: vi.fn() });
    expect(await screen.findByRole("heading", { name: "AC Repair" })).toBeVisible();

    expect(pressBack()).toBe(true);
    expect(plumberTile()).toBeVisible();
    expect(pressBack()).toBe(false);
  });

  // FAILURE CAUGHT: back swallowed on the error screen, closing a category
  // nobody can see.
  it("is not handled while the lists failed to refresh", async () => {
    const { rerender } = renderPicker();
    await openPlumber();
    list.failed = true;
    rerender();
    expect(screen.getByRole("button", { name: "Try again" })).toBeVisible();

    expect(pressBack()).toBe(false);
  });
});
