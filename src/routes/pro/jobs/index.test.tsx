/**
 * The Pro's Jobs list: Active / Past (SVC-526 F1, the shared Segmented).
 *
 * FAILURE CAUGHT: the view switch's onValueChange not reaching the page, so
 * Past is shown as selected while the list still asks for active jobs, or the
 * selection not moving at all. The control's look and keyboard are pinned in
 * Segmented.test.tsx; this pins the Pro screen's use of it.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const useProJobs = vi.fn((_scope: "active" | "past") => ({
  data: { pages: [{ items: [], total: 0 }] },
  isLoading: false,
  isError: false,
  error: null,
}));

vi.mock("@/hooks/usePro", () => ({
  PRO_JOBS_PER_PAGE: 50,
  useProJobs: (scope: "active" | "past") => useProJobs(scope),
}));
vi.mock("@/lib/auth-context", () => ({
  useAuth: () => ({ user: { name: "Ravi" } }),
}));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (opts: { component: unknown }) => opts,
  Link: ({ children, ...props }: React.PropsWithChildren<Record<string, unknown>>) => (
    <a {...props}>{children}</a>
  ),
}));
vi.mock("@/components/AccountAvatar", () => ({ AccountAvatar: () => <div /> }));

import { Route } from "@/routes/pro/jobs/index";

const Page = (Route as unknown as { component: () => React.ReactElement }).component;

beforeEach(() => {
  useProJobs.mockClear();
});

describe("Pro jobs view switch", () => {
  it("opens on Active and asks for active jobs", () => {
    render(<Page />);
    expect(screen.getByRole("radio", { name: /^active$/i })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(useProJobs).toHaveBeenLastCalledWith("active");
  });

  it("moves to Past, and asks for past jobs, when the Pro picks it", async () => {
    render(<Page />);

    await userEvent.click(screen.getByRole("radio", { name: /^past$/i }));

    expect(screen.getByRole("radio", { name: /^past$/i })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("radio", { name: /^active$/i })).toHaveAttribute(
      "aria-checked",
      "false",
    );
    expect(useProJobs).toHaveBeenLastCalledWith("past");
  });

  it("labels the tabs Active and Past in sentence case", () => {
    // FAILURE CAUGHT: the en strings are lowercase again, or a CSS case
    // transform comes back to hide them; SVC-526 R2-1 found "active"/"past"
    // on the phone after the Segmented switch dropped `capitalize`.
    render(<Page />);
    expect(screen.getByRole("radio", { name: "Active" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Past" })).toBeInTheDocument();
  });
});

describe("a late job in the list (SVC-557)", () => {
  const show = (minutesAgo: number) => {
    const list = {
      jobs: [
        {
          id: "b1",
          status: "ACCEPTED",
          service: { name: "Tap repair" },
          address: { full: "" },
          hasSlot: true,
          scheduledAt: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
          statusHistory: [],
        },
      ],
      total: 1,
    };
    useProJobs.mockReturnValue({
      data: list,
      isLoading: false,
      isError: false,
      error: null,
    } as unknown as ReturnType<typeof useProJobs>);
    render(<Page />);
  };

  // FAILURE CAUGHT: "Late by" in the same grey as "in 20 min", or grey and
  // warning at once, where the winner depends on CSS order.
  it("is in the warning colour", () => {
    show(25.5);
    expect(screen.getByText("Late by 25 min")).toHaveClass("text-warning");
    expect(screen.getByText("Late by 25 min")).not.toHaveClass("text-muted-foreground");
  });

  it("stays muted when it isn't late", () => {
    show(3);
    expect(screen.getByText("now")).toHaveClass("text-muted-foreground");
    expect(screen.getByText("now")).not.toHaveClass("text-warning");
  });
});
