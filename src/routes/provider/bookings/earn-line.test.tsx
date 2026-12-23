/**
 * SVC-539: the earn line on the SP's job rows says the right thing about the
 * SP's money for each status.
 *
 * `providerPayout` is what the job pays when it is done. On a cancelled or
 * expired job it was never earned (a paid online cancel credits a flat ₹49 to
 * the wallet, which is not this number), so the row shows no amount there.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Booking, BookingStatus } from "@/lib/mock-data";

const { bookings } = vi.hoisted(() => ({ bookings: vi.fn() }));

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (opts: unknown) => opts,
  Link: ({ children, params }: React.PropsWithChildren<{ params?: { bookingId?: string } }>) => (
    <a data-testid={`job-${params?.bookingId ?? ""}`}>{children}</a>
  ),
}));
vi.mock("@/hooks/useApi", () => ({
  useBookings: () => bookings(),
  useBookingsTotal: () => ({ total: 0, truncated: false }),
}));
vi.mock("@/lib/auth-context", () => ({ useAuth: () => ({ user: { name: "Ravi" } }) }));
vi.mock("@/hooks/useServiceRequestBadge", () => ({
  useServiceRequestBadge: () => ({ count: 0, label: "" }),
}));
vi.mock("@/components/AccountAvatar", () => ({ AccountAvatar: () => null }));
vi.mock("@/components/provider/WorkStatusPill", () => ({ WorkStatusPill: () => null }));

import { Route } from "@/routes/provider/bookings/index";
import { FixedLanguage } from "@/i18n/LanguageProvider";

const Page = (Route as unknown as { component: () => React.ReactElement }).component;

// Each job pays a different amount, so a row can be told apart by its figure.
const PAYOUT: Record<BookingStatus, number> = {
  REQUESTED: 101,
  ACCEPTED: 102,
  EN_ROUTE: 103,
  IN_PROGRESS: 104,
  COMPLETED: 105,
  CANCELLED: 106,
  EXPIRED: 107,
};

const job = (status: BookingStatus) =>
  ({
    id: status,
    status,
    service: { name: `Job ${status}` },
    address: { id: "a1", full: "", label: "Home", lat: 0, lng: 0 },
    providerPayout: PAYOUT[status],
    createdAt: "2026-12-01T10:00:00Z",
    statusHistory: [],
  }) as unknown as Booking;

beforeEach(() => {
  bookings.mockReturnValue({
    data: (Object.keys(PAYOUT) as BookingStatus[]).map(job),
    isLoading: false,
    isError: false,
    error: null,
  });
});

async function renderTab(tab: "active" | "past") {
  render(
    <FixedLanguage lang="en">
      <Page />
    </FixedLanguage>,
  );
  if (tab === "past") await userEvent.click(screen.getByRole("radio", { name: "Past" }));
}

const row = (status: BookingStatus) => screen.getByTestId(`job-${status}`);

describe("the SP's job row earn line (SVC-539)", () => {
  // FAILURE CAUGHT: "You earn ₹106" on a cancelled job: the app telling an SP
  // they are owed money for work that never happened (audit V16).
  it.each(["CANCELLED", "EXPIRED"] as const)("%s shows no amount at all", async (status) => {
    await renderTab("past");
    expect(within(row(status)).queryByText(/You earn/)).toBeNull();
    expect(within(row(status)).queryByText(/₹/)).toBeNull();
  });

  // FAILURE CAUGHT: a finished job still reads "You earn", as if the money
  // were still to come.
  it("COMPLETED says You earned, in the past tense", async () => {
    await renderTab("past");
    expect(within(row("COMPLETED")).getByText("You earned ₹105")).toBeInTheDocument();
    expect(within(row("COMPLETED")).queryByText(/You earn ₹/)).toBeNull();
  });

  // FAILURE CAUGHT: a guard written too wide (e.g. on the Past tab, or on
  // everything but ACCEPTED) takes the figure off jobs still in flight.
  it.each([
    ["ACCEPTED", "active", "You earn ₹102"],
    ["EN_ROUTE", "active", "You earn ₹103"],
    ["IN_PROGRESS", "active", "You earn ₹104"],
    ["REQUESTED", "past", "You earn ₹101"],
  ] as const)("%s keeps You earn", async (status, tab, line) => {
    await renderTab(tab);
    expect(within(row(status)).getByText(line)).toBeInTheDocument();
  });
});
