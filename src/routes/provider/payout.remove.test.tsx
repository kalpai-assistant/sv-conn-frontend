/** Removing payout details asks first, and says so in red (SVC-557). */
import { expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";

const { remove } = vi.hoisted(() => ({ remove: vi.fn(() => Promise.resolve()) }));
const mutation = { mutateAsync: vi.fn(), isPending: false };

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (opts: unknown) => opts,
  Link: ({ children }: React.PropsWithChildren) => <a>{children}</a>,
}));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }) }));
vi.mock("@/hooks/useApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/hooks/useApi")>()),
  useProviderProfile: () => ({
    data: {
      payout_method: "upi",
      payout_set: true,
      payout_display: "test@upi",
      payout_methods_stored: ["upi"],
    },
    isLoading: false,
    isError: false,
  }),
  useUpdatePayout: () => mutation,
  useSetPayoutMethod: () => mutation,
  useRemovePayoutMethod: () => ({ mutateAsync: remove, isPending: false }),
}));

import { Route } from "@/routes/provider/payout";

const Page = (Route as unknown as { component: () => React.JSX.Element }).component;

// FAILURE CAUGHT: wiping both payout methods looks like a safe tap, or happens
// without the question.
it("removes only from a destructive confirm", () => {
  render(<Page />);
  fireEvent.click(screen.getByRole("button", { name: /remove/i }));
  expect(remove).not.toHaveBeenCalled();

  const confirm = within(screen.getByRole("alertdialog")).getByRole("button", { name: /remove/i });
  expect(confirm).toHaveClass("bg-destructive");
  fireEvent.click(confirm);
  expect(remove).toHaveBeenCalledTimes(1);
});
