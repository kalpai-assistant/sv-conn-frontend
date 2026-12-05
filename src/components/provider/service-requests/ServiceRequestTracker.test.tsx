/**
 * The SP's service request tracker (SVC-439). The real hooks, React Query and
 * components run; only `apiFetch` is faked, plus the router's Link / navigate.
 */
import { StrictMode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "@/lib/api";

const { apiFetch, navigate, toastError } = vi.hoisted(() => ({
  apiFetch: vi.fn(),
  navigate: vi.fn(),
  toastError: vi.fn(),
}));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { error: toastError }) }));
vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  apiFetch: (...args: unknown[]) => apiFetch(...args),
}));
vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => navigate,
  Link: ({
    to,
    search,
    children,
    className,
  }: React.PropsWithChildren<{
    to: string;
    search?: Record<string, string>;
    className?: string;
  }>) => (
    <a href={search ? `${to}?${new URLSearchParams(search).toString()}` : to} className={className}>
      {children}
    </a>
  ),
}));

import { ServiceRequestTracker } from "@/components/provider/service-requests/ServiceRequestTracker";

type Row = Record<string, unknown>;
const base = (id: string, over: Row = {}): Row => ({
  id,
  proposed_name: `Proposal ${id}`,
  status: "PENDING",
  rejection_reason: null,
  created_at: new Date().toISOString(),
  resolved_at: null,
  created_service_id: null,
  created_service_name: null,
  created_service_active: null,
  recommended_service_id: null,
  recommended_service_name: null,
  recommended_service_active: null,
  seen_at: null,
  dismissed_at: null,
  adopted_at: null,
  archived: false,
  ...over,
});

const PENDING = base("p1");
const APPROVED = base("a1", {
  status: "APPROVED",
  created_service_id: "svc-new",
  created_service_name: "Balcony grill painting",
  created_service_active: true,
});
const RECOMMENDED = base("r1", {
  status: "REJECTED_WITH_RECOMMENDATION",
  recommended_service_id: "svc-alt",
  recommended_service_name: "Grill painting",
  recommended_service_active: true,
});
const REJECTED = base("x1", {
  status: "REJECTED_WITH_REASON",
  rejection_reason: "Too vague, add detail",
});

let rows: Row[];
let adopt: () => Promise<unknown>;
let dismiss: () => Promise<unknown>;
const scrollIntoView = vi.fn();

beforeEach(() => {
  rows = [PENDING, APPROVED, RECOMMENDED, REJECTED];
  adopt = () => Promise.resolve({ service_id: "svc-alt" });
  dismiss = () => Promise.resolve({});
  toastError.mockReset();
  apiFetch.mockReset();
  navigate.mockReset();
  scrollIntoView.mockReset();
  Element.prototype.scrollIntoView = scrollIntoView;
  apiFetch.mockImplementation((path: string) => {
    if (path === "/providers/me/service-requests") return Promise.resolve(rows);
    if (path === "/providers/me/service-requests/seen") {
      return Promise.resolve({ unseen_resolved_count: 0 });
    }
    if (path === "/providers/me/service-requests/summary") {
      return Promise.resolve({
        pending_count: 1,
        max_pending: 5,
        banned_until: null,
        unseen_resolved_count: 0,
      });
    }
    if (path.endsWith("/adopt-recommendation")) return adopt();
    if (path.endsWith("/dismiss")) return dismiss();
    return Promise.reject(new Error(`unexpected ${path}`));
  });
});

function renderTracker(focus?: string, client = newClient()) {
  return render(
    <QueryClientProvider client={client}>
      <ServiceRequestTracker focus={focus} />
    </QueryClientProvider>,
  );
}

function newClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

const row = (id: string) => screen.getByTestId(`service-request-${id}`);
const calls = (suffix: string) => apiFetch.mock.calls.filter(([p]) => String(p).endsWith(suffix));

describe("rows by status", () => {
  // FAILURE CAUGHT: a status rendered with the wrong line or an action it must
  // not have (Dismiss on a PENDING or APPROVED row: decision 7).
  it("shows each status's line and only its own actions", async () => {
    renderTracker();
    await screen.findByTestId("service-request-p1");

    const pending = within(row("p1"));
    expect(
      pending.getByText("Submitted today · Admin review within 2 business days"),
    ).toBeVisible();
    expect(pending.queryByRole("button")).toBeNull();
    expect(pending.queryByRole("link")).toBeNull();

    const approved = within(row("a1"));
    expect(approved.getByText("Added to your services as Balcony grill painting")).toBeVisible();
    expect(approved.getByRole("link", { name: "Set your price" })).toHaveAttribute(
      "href",
      "/provider/profile?pricing=svc-new",
    );
    expect(approved.queryByRole("button", { name: "Dismiss" })).toBeNull();

    const recommended = within(row("r1"));
    expect(recommended.getByText("Admin suggests: Grill painting")).toBeVisible();
    expect(recommended.getByRole("button", { name: "Use this instead" })).toBeVisible();
    expect(recommended.getByRole("button", { name: "Dismiss" })).toBeVisible();

    const rejected = within(row("x1"));
    expect(rejected.getByText("Reason: Too vague, add detail")).toBeVisible();
    expect(rejected.getByRole("button", { name: "Dismiss" })).toBeVisible();
    expect(rejected.queryByRole("button", { name: "Use this instead" })).toBeNull();
  });

  // FAILURE CAUGHT: the admin approves "Aquarium Cleaning" as "Aquarium Tank
  // Cleaning" and the SP's row never says so (SVC-435 E2E F1): the SP looks
  // in their services for a name that isn't there. The title stays what the
  // SP typed; the line names the service the admin created.
  it("names the service the admin created when it was approved under a new name", async () => {
    rows = [
      base("a2", {
        status: "APPROVED",
        proposed_name: "Aquarium Cleaning",
        created_service_id: "svc-aq",
        created_service_name: "Aquarium Tank Cleaning",
        created_service_active: true,
      }),
    ];
    renderTracker();
    await screen.findByTestId("service-request-a2");

    const approved = within(row("a2"));
    expect(approved.getByText("Aquarium Cleaning")).toBeVisible();
    expect(approved.getByText("Added to your services as Aquarium Tank Cleaning")).toBeVisible();
  });

  // FAILURE CAUGHT: an approved row whose created service name is missing
  // (null from the API) renders "…as " or "…as null" instead of the plain line.
  it("keeps the plain approved line when the created service has no name", async () => {
    rows = [
      base("a3", {
        status: "APPROVED",
        created_service_id: "svc-x",
        created_service_name: null,
        created_service_active: true,
      }),
    ];
    renderTracker();
    await screen.findByTestId("service-request-a3");

    const approved = within(row("a3"));
    expect(approved.getByText("Added to your services")).toBeVisible();
    expect(approved.queryByText(/as\s*(null)?$/)).toBeNull();
  });

  // FAILURE CAUGHT: an action offered for a service the admin has since
  // switched off, which opens an empty Prices panel or 422s.
  it("hides Set your price and Use this instead when their service is switched off", async () => {
    rows = [
      { ...APPROVED, created_service_active: false },
      { ...RECOMMENDED, recommended_service_active: false },
    ];
    renderTracker();
    await screen.findByTestId("service-request-a1");

    expect(within(row("a1")).queryByRole("link", { name: "Set your price" })).toBeNull();
    expect(within(row("r1")).queryByRole("button", { name: "Use this instead" })).toBeNull();
    expect(within(row("r1")).getByRole("button", { name: "Dismiss" })).toBeVisible();
  });

  // FAILURE CAUGHT: archived rows mixed in with live ones instead of the
  // bottom section.
  it("puts archived rows in the Archived section at the bottom", async () => {
    rows = [{ ...REJECTED, archived: true, dismissed_at: "2026-11-01T00:00:00Z" }, PENDING];
    renderTracker();
    const heading = await screen.findByRole("heading", { name: "Archived" });
    const section = heading.closest("section")!;

    expect(within(section).getByTestId("service-request-x1")).toBeVisible();
    expect(within(section).queryByTestId("service-request-p1")).toBeNull();
    expect(
      heading.compareDocumentPosition(row("p1")) & Node.DOCUMENT_POSITION_PRECEDING,
    ).toBeTruthy();
  });

  it("shows the empty state with a way to request a service", async () => {
    rows = [];
    renderTracker();

    expect(await screen.findByText("No service requests yet")).toBeVisible();
    expect(screen.getByRole("link", { name: "Request a new service" })).toHaveAttribute(
      "href",
      "/provider/request-service",
    );
  });
});

describe("actions", () => {
  // FAILURE CAUGHT: adopt navigating before the service is added (Prices then
  // lacks it), or to the wrong service.
  it("Use this instead adopts, then opens the suggested service's Prices", async () => {
    renderTracker();
    await screen.findByTestId("service-request-r1");

    fireEvent.click(within(row("r1")).getByRole("button", { name: "Use this instead" }));

    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith({
        to: "/provider/profile",
        search: { pricing: "svc-alt" },
      }),
    );
    expect(calls("/r1/adopt-recommendation")).toHaveLength(1);
  });

  // FAILURE CAUGHT (tracking review B1): the SP came from the profile, so
  // ["providerServices"] is warm without the adopted service. ServicesPicker's
  // one-shot deep-open then misses it, skips Prices and clears ?pricing before
  // the refetch lands. The cache must hold the id by the time we navigate.
  it("adds the adopted service to a warm services cache before navigating", async () => {
    const client = newClient();
    client.setQueryData(["providerServices"], ["svc-other"]);
    let cachedAtNavigate: unknown;
    navigate.mockImplementation(() => {
      cachedAtNavigate = client.getQueryData(["providerServices"]);
    });
    renderTracker(undefined, client);
    await screen.findByTestId("service-request-r1");

    fireEvent.click(within(row("r1")).getByRole("button", { name: "Use this instead" }));

    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(cachedAtNavigate).toEqual(["svc-other", "svc-alt"]);
  });

  it("leaves a never-fetched services cache empty", async () => {
    const client = newClient();
    renderTracker(undefined, client);
    await screen.findByTestId("service-request-r1");

    fireEvent.click(within(row("r1")).getByRole("button", { name: "Use this instead" }));

    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(client.getQueryState(["providerServices"])?.data).toBeUndefined();
  });

  // FAILURE CAUGHT: a failed adopt navigating anyway (Prices without the
  // service) or failing silently.
  it("a failed adopt says why and stays", async () => {
    adopt = () => Promise.reject(new ApiError(422, "gone"));
    renderTracker();
    await screen.findByTestId("service-request-r1");

    fireEvent.click(within(row("r1")).getByRole("button", { name: "Use this instead" }));

    expect(await within(row("r1")).findByRole("alert")).toHaveTextContent(
      "That service is no longer offered.",
    );
    expect(navigate).not.toHaveBeenCalled();
  });

  it("Dismiss calls dismiss for that row", async () => {
    renderTracker();
    await screen.findByTestId("service-request-x1");

    fireEvent.click(within(row("x1")).getByRole("button", { name: "Dismiss" }));

    await waitFor(() => expect(calls("/x1/dismiss")).toHaveLength(1));
  });

  // FAILURE CAUGHT (SVC-508): a failed dismiss doing nothing visible (E2E), or
  // the row losing its Dismiss button although nothing was dismissed.
  it("a failed dismiss says so and keeps Dismiss", async () => {
    dismiss = () => Promise.reject(new ApiError(500, "boom"));
    renderTracker();
    await screen.findByTestId("service-request-x1");

    fireEvent.click(within(row("x1")).getByRole("button", { name: "Dismiss" }));

    await waitFor(() => expect(toastError).toHaveBeenCalledTimes(1));
    expect(within(row("x1")).getByRole("button", { name: "Dismiss" })).toBeEnabled();
  });

  // FAILURE CAUGHT (SVC-508 device pass, F1): offline, fetch rejects with a
  // TypeError, and errorText shows its message, so the SP read "Failed to fetch".
  it("a dismiss that never reaches the server says so in our words", async () => {
    dismiss = () => Promise.reject(new TypeError("Failed to fetch"));
    renderTracker();
    await screen.findByTestId("service-request-x1");

    fireEvent.click(within(row("x1")).getByRole("button", { name: "Dismiss" }));

    await waitFor(() => expect(toastError).toHaveBeenCalledTimes(1));
    expect(toastError).toHaveBeenCalledWith("Couldn't dismiss it. Please try again.");
  });

  // FAILURE CAUGHT: the F1 fix swallowing the server's own message (e.g. a 404
  // for a request that's gone), which says more than the generic copy.
  it("a dismiss the server refuses shows the server's message", async () => {
    dismiss = () => Promise.reject(new ApiError(404, "That request no longer exists."));
    renderTracker();
    await screen.findByTestId("service-request-x1");

    fireEvent.click(within(row("x1")).getByRole("button", { name: "Dismiss" }));

    await waitFor(() => expect(toastError).toHaveBeenCalledWith("That request no longer exists."));
  });
});

describe("a dismissed row (SVC-508)", () => {
  const DAY = 24 * 60 * 60 * 1000;
  const dismissedAgo = (id: string, days: number, archived = false) =>
    base(id, {
      status: "REJECTED_WITH_REASON",
      rejection_reason: "Too vague",
      dismissed_at: new Date(NOW.getTime() - days * DAY).toISOString(),
      archived,
    });
  const NOW = new Date(2026, 11, 3, 12, 0, 0);

  // FAILURE CAUGHT: an off-by-one in the calendar-day count (dismissed today
  // must say 7, the backend's ARCHIVE_AFTER_DISMISS), a negative count once the
  // 7 days are up, or the label on a row already archived.
  it("says when it moves to Archived: 7 days, 1 day, today; archived rows say nothing", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    try {
      rows = [
        dismissedAgo("d0", 0),
        dismissedAgo("d6", 6),
        dismissedAgo("d9", 9),
        dismissedAgo("da", 8, true),
      ];
      renderTracker();
      await screen.findByTestId("service-request-d0");

      expect(within(row("d0")).getByText("Dismissed · moves to Archived in 7 days")).toBeVisible();
      expect(within(row("d6")).getByText("Dismissed · moves to Archived in 1 day")).toBeVisible();
      expect(within(row("d9")).getByText("Dismissed · moves to Archived today")).toBeVisible();
      expect(within(row("da")).queryByText(/moves to Archived/)).toBeNull();
      // Dismissed rows offer no second Dismiss.
      expect(within(row("d0")).queryByRole("button", { name: "Dismiss" })).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("opening the tracker", () => {
  // FAILURE CAUGHT: /seen never sent (the badge never clears) or sent on every
  // render.
  // StrictMode runs the mount effect twice, as the dev build does.
  it("marks the requests seen once", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <StrictMode>
        <QueryClientProvider client={client}>
          <ServiceRequestTracker />
        </QueryClientProvider>
      </StrictMode>,
    );
    await screen.findByTestId("service-request-p1");

    await waitFor(() => expect(calls("/service-requests/seen")).toHaveLength(1));
  });

  // FAILURE CAUGHT: a push tap landing on the top of the list instead of the
  // request it was about.
  it("scrolls to and outlines the focused row", async () => {
    renderTracker("x1");

    await waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(1));
    expect(scrollIntoView.mock.contexts[0]).toBe(row("x1"));
    expect(row("x1").className).toContain("ring-primary");
    expect(row("p1").className).not.toContain("ring-primary");
  });

  // FAILURE CAUGHT: a list refetch inside the highlight window cancelling the
  // timer, so the outline stays on the row for good.
  it("clears the outline after a few seconds, even if the list refetches meanwhile", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      render(
        <QueryClientProvider client={client}>
          <ServiceRequestTracker focus="x1" />
        </QueryClientProvider>,
      );
      await waitFor(() => expect(row("x1").className).toContain("ring-primary"));
      rows = [...rows];
      await act(() => client.invalidateQueries({ queryKey: ["serviceRequests"] }));
      await act(async () => {
        vi.advanceTimersByTime(4500);
      });
      expect(row("x1").className).not.toContain("ring-primary");
    } finally {
      vi.useRealTimers();
    }
  });
});
