/**
 * Pro home's job card (SVC-541): the next action is the 48 px full-width CTA,
 * and the slot time is the screen's one display element (Spec E1-5: one
 * `text-2xl bold` per screen; Pro home shows no money, so it's the time).
 *
 * The real JobActions render; only their data hooks are faked.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { Booking } from "@/lib/mock-data";
import { dueIn } from "@/lib/job-status";

const { jobs } = vi.hoisted(() => ({ jobs: { value: [] as unknown[] } }));

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (opts: unknown) => opts,
  Link: ({ children, className }: React.PropsWithChildren<{ className?: string }>) => (
    <a className={className}>{children}</a>
  ),
  useNavigate: () => vi.fn(),
  useRouterState: ({ select }: { select: (s: unknown) => unknown }) =>
    select({ location: { pathname: "/pro" } }),
}));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }) }));
vi.mock("@/lib/auth-context", () => ({ useAuth: () => ({ user: { id: "pro1" } }) }));
vi.mock("@/components/pro/ProHeader", () => ({ ProHeader: () => null }));
vi.mock("@/hooks/useProHeartbeat", () => ({
  recheckProLocation: vi.fn(),
  useProLocationStatus: () => "granted",
}));
vi.mock("@/hooks/useApi", () => ({
  useCancelBooking: () => ({ mutate: vi.fn(), isPending: false }),
  useMarkEnRoute: () => ({ mutate: vi.fn(), isPending: false }),
  useStartBooking: () => ({ mutate: vi.fn(), isPending: false }),
  useCompleteBooking: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@/hooks/usePro", () => ({
  useProMe: () => ({
    data: { kyc_status: "verified", is_online: false, team_name: "Team" },
  }),
  useProJobs: () => ({ data: { jobs: jobs.value }, isLoading: false, isError: false }),
  useProEnRoute: () => ({ mutate: vi.fn(), isPending: false }),
  useProStart: () => ({ mutate: vi.fn(), isPending: false }),
  useProComplete: () => ({ mutate: vi.fn(), isPending: false }),
  useDeclineProJob: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@/hooks/useWorkStatus", () => ({
  useProWorkStatus: () => ({
    isOnline: false,
    loaded: true,
    pending: null,
    canGoOnline: true,
    canGoOffline: true,
    setOnline: vi.fn(),
  }),
}));

import { Route as ProHome } from "@/routes/pro/index";

const Home = (ProHome as unknown as { component: () => React.JSX.Element }).component;

const NOW = new Date("2026-12-23T10:00:00");

function job(over: Partial<Booking>): Booking {
  return {
    id: "b1",
    status: "ACCEPTED",
    service: { name: "Bathroom deep cleaning" },
    address: { full: "" },
    scheduledAt: "2026-12-23T10:45:00",
    createdAt: "2026-12-23T08:00:00",
    statusHistory: [],
    ...over,
  } as unknown as Booking;
}

/** Everything at the Display step or above. */
const display = (root: HTMLElement) =>
  [...root.querySelectorAll<HTMLElement>("[class]")].filter((el) =>
    /\btext-(2xl|3xl|4xl|5xl|6xl)\b/.test(el.getAttribute("class") ?? ""),
  );

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});
afterEach(() => vi.useRealTimers());

describe("Pro home's current job (SVC-541)", () => {
  // FAILURE CAUGHT: Pro home's NextAction doesn't pass size="lg", so the one
  // thing a Pro does next stays a 36 px button, and the way out stays a bare
  // link under it.
  it("makes the next action the full-width 48 px button and the way out secondary", () => {
    jobs.value = [job({})];
    render(<Home />);
    expect(screen.getByRole("button", { name: /on my way/ })).toHaveClass(
      "w-full",
      "h-12",
      "rounded-lg",
      "text-base",
      "font-semibold",
    );
    expect(screen.getByRole("button", { name: /Can’t do this job/ })).toHaveClass("h-10");
  });

  // FAILURE CAUGHT: the slot time left at text-xs in the header bar, or a
  // second display-size element competing with it.
  it("makes the slot time the one display element, in the card body", () => {
    jobs.value = [job({}), job({ id: "b2", scheduledAt: "2026-12-23T15:00:00" })];
    const { container } = render(<Home />);
    const els = display(container);
    expect(els).toHaveLength(1);
    expect(els[0]).toHaveTextContent(dueIn(job({}), NOW).text);
    expect(els[0]).toHaveClass("text-2xl", "font-bold");
    // In the body (inside the job's link), not the primary header bar.
    expect(els[0].closest("a")).not.toBeNull();
    expect(els[0].closest(".bg-primary")).toBeNull();
  });

  // FAILURE CAUGHT (SVC-557): the big line still in the ordinary colour when
  // late, a second display element for it, or a queued row left muted.
  it("shows a late job, and a late queued one, in the warning colour", () => {
    const late = { hasSlot: true, scheduledAt: "2026-12-23T09:35:00" };
    jobs.value = [job(late), job({ id: "b2", ...late })];
    const { container } = render(<Home />);
    const [big, row] = screen.getAllByText("Late by 25 min");
    expect(display(container)).toEqual([big]);
    expect(big).toHaveClass("text-2xl", "font-bold", "text-warning");
    expect(big).not.toHaveClass("text-foreground");
    expect(row).toHaveClass("text-warning");
  });

  // FAILURE CAUGHT: the warning colour on every job, or on past slots that
  // still read "now".
  it("keeps the usual colours when nothing is late", () => {
    const now = { hasSlot: true, scheduledAt: "2026-12-23T09:57:00" };
    jobs.value = [job(now), job({ id: "b2", ...now })];
    render(<Home />);
    const [big, row] = screen.getAllByText("now");
    expect(big).toHaveClass("text-foreground");
    for (const el of [big, row]) expect(el).not.toHaveClass("text-warning");
  });

  // FAILURE CAUGHT: a job with no slot time renders an empty display node (a
  // 32 px gap above the service name) or a placeholder.
  it("renders no display element when the job has no slot time", () => {
    jobs.value = [job({ scheduledAt: "" })];
    const { container } = render(<Home />);
    expect(display(container)).toHaveLength(0);
    expect(screen.getByText("Bathroom deep cleaning")).toBeInTheDocument();
  });

  // FAILURE CAUGHT: EN_ROUTE drifting from the PIN entry (D7: it has no button,
  // so the full-width rule doesn't apply and nothing there changes).
  it("keeps the PIN entry on the way, with no big button", () => {
    jobs.value = [job({ status: "EN_ROUTE" })];
    render(<Home />);
    // Scoped to the job card: the status card's own "Go online" is h-12.
    const card = screen.getByText("Ask for the 4-digit PIN").closest("section")!;
    expect(card).toHaveTextContent("Bathroom deep cleaning");
    expect(card.querySelector("button.h-12")).toBeNull();
  });
});
