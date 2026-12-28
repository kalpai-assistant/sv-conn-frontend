/**
 * SVC-438 in the services list: the "Request a new service" entry (profile
 * only) and the note on a subscribed service of an SP who isn't verified yet.
 * An approved request (SVC-441) can add a service to such an SP.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const apiFetch = vi.fn();
vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  apiFetch: (...args: unknown[]) => apiFetch(...args),
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({
    to,
    children,
    className,
  }: React.PropsWithChildren<{ to: string; className?: string }>) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
}));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }) }));
vi.mock("@/hooks/useApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/hooks/useApi")>()),
  useServices: () => ({
    data: [
      {
        id: "s1",
        name: "AC gas charging",
        categoryId: "c1",
        categoryName: "AC Repair",
        price: 1999,
        payout: 1500,
        variants: [],
      },
    ],
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
  useCategories: () => ({
    data: [{ id: "c1", name: "AC Repair", slug: "ac-repair", sortOrder: 1 }],
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
}));

import { ServicesPicker } from "@/components/provider/ServicesPicker";

beforeEach(() => {
  apiFetch.mockReset();
  apiFetch.mockImplementation((path: string) => {
    if (path === "/providers/me/services") {
      return Promise.resolve([{ id: "ps1", provider_id: "sp", service_id: "s1" }]);
    }
    if (path === "/providers/me/pricing") return Promise.resolve({ services: [] });
    return Promise.reject(new Error(`unexpected ${path}`));
  });
});

function renderPicker(props: Parameters<typeof ServicesPicker>[0]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ServicesPicker {...props} />
    </QueryClientProvider>,
  );
}

async function openCategory() {
  fireEvent.click(await screen.findByRole("button", { name: /AC Repair/ }));
  await screen.findByText("AC gas charging");
}

const SUBMITTED = "Verification pending: you'll get bookings once your KYC is verified";
const DO_KYC = "Complete your KYC to start getting bookings";

describe("unverified note on a subscribed service", () => {
  // FAILURE CAUGHT: the note shown to a verified SP, or the wrong instruction
  // ("complete your KYC" to an SP whose documents are already in review).
  it.each([
    ["submitted", SUBMITTED],
    ["pending", DO_KYC],
    ["rejected", DO_KYC],
  ])("kyc %s says the right thing", async (kycStatus, text) => {
    renderPicker({ kycStatus });
    await openCategory();

    expect(await screen.findByText(text)).toBeVisible();
  });

  it("verified shows no note", async () => {
    renderPicker({ kycStatus: "verified" });
    await openCategory();

    expect(screen.queryByText(SUBMITTED)).toBeNull();
    expect(screen.queryByText(DO_KYC)).toBeNull();
  });
});

describe("Request a new service entry", () => {
  // FAILURE CAUGHT: the entry leaking into onboarding (decision 7), or showing
  // while the list is locked.
  it("shows only when asked for, and never while locked", async () => {
    renderPicker({ requestServiceEntry: true });
    expect(await screen.findByRole("link", { name: "Request a new service" })).toHaveAttribute(
      "href",
      "/provider/request-service",
    );
  });

  it("is absent by default (onboarding) and when locked", async () => {
    renderPicker({});
    await screen.findByRole("button", { name: /AC Repair/ });
    expect(screen.queryByRole("link", { name: "Request a new service" })).toBeNull();
  });

  it("is absent when locked even if asked for", async () => {
    renderPicker({ requestServiceEntry: true, locked: true });
    await screen.findByRole("button", { name: /AC Repair/ });
    expect(screen.queryByRole("link", { name: "Request a new service" })).toBeNull();
  });
});

describe("while the lists load (SVC-559)", () => {
  /** The subscriptions never answer, so the picker stays on its skeleton. */
  const neverLoads = () => apiFetch.mockImplementation(() => new Promise(() => {}));
  const placeholders = () =>
    screen.queryAllByTestId("link-placeholder").map((el) => el.getAttribute("data-label"));

  // FAILURE CAUGHT: no room kept for the two links, so the grid drops a line
  // or two when they appear; or five cells short of the real grid.
  it("holds the place of both links and all seven tiles on the profile", () => {
    neverLoads();
    renderPicker({ requestServiceEntry: true });
    expect(placeholders()).toEqual(["Request a new service", "My service requests"]);
    expect(screen.getAllByTestId("tile-skeleton")).toHaveLength(7);
  });

  // FAILURE CAUGHT: a placeholder a screen reader reads out, or that a tap or
  // Tab can reach, before there is a link to follow.
  it("puts nothing there to read, tap or focus", () => {
    neverLoads();
    renderPicker({ requestServiceEntry: true });
    expect(screen.queryByText("Request a new service")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
    for (const el of screen.getAllByTestId("link-placeholder")) {
      expect(el).toHaveAttribute("aria-hidden", "true");
      expect(el).not.toHaveAttribute("tabindex");
    }
  });

  // FAILURE CAUGHT: room kept for links that never come, so the grid jumps up.
  it.each([
    ["onboarding", {}],
    ["a locked picker", { requestServiceEntry: true, locked: true }],
  ])("keeps no room for them in %s", (_, props) => {
    neverLoads();
    renderPicker(props);
    expect(screen.getAllByTestId("tile-skeleton")).toHaveLength(7);
    expect(placeholders()).toEqual([]);
  });
});

describe("the count of selected services (SVC-559)", () => {
  // FAILURE CAUGHT: the count back beside the description. It appears after
  // loading, narrows that text by a third, and the extra line moves the grid.
  it("shares a row with the title, never with the description", async () => {
    renderPicker({});
    const count = await screen.findByText("1 selected");
    expect(count.parentElement).toContainElement(
      screen.getByRole("heading", { name: "Services I offer" }),
    );
    expect(count.parentElement).not.toHaveTextContent("Pick the categories you work in");
  });
});
