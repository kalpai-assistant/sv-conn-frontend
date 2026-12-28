/**
 * Android back on the wizard's services step with a category open (SVC-555),
 * with the real ServicesPicker: the other onboarding tests mock it, so none of
 * them can see which of the two back handlers comes first.
 */
import type { ReactElement, ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@/lib/auth-context", () => ({
  useAuth: () => ({
    user: { id: "sp-a", name: "Person A", role: "provider", i18n_enabled: false },
    updateUser: vi.fn(),
    logout: vi.fn(),
  }),
}));
vi.mock("@/hooks/useApi", async (importOriginal) => {
  const loaded = (data: unknown) => () => ({
    data,
    isLoading: false,
    isFetching: false,
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  });
  const mutation = () => ({ mutateAsync: vi.fn(), mutate: vi.fn(), isPending: false });
  return {
    ...(await importOriginal<typeof import("@/hooks/useApi")>()),
    useProviderProfile: loaded({ kyc_status: "pending", business_name: null, is_online: false }),
    useProviderServices: loaded([]),
    useMyPricing: loaded({ services: [] }),
    useCategories: loaded([{ id: "c1", name: "Plumber", slug: "plumber", sortOrder: 1 }]),
    useServices: loaded([
      {
        id: "s1",
        name: "Tap repair",
        categoryId: "c1",
        categoryName: "Plumber",
        price: 299,
        payout: 200,
        variants: [],
      },
    ]),
    useToggleProviderService: mutation,
    useUpdateName: mutation,
    useUpdateLanguages: mutation,
    useUploadPhoto: mutation,
    useUpdateBusinessName: mutation,
    useUploadBusinessImage: mutation,
    useSubmitKyc: mutation,
    useSetOnlineStatus: mutation,
  };
});
vi.mock("@/lib/fcm", () => ({ clearFcmToken: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (opts: { component: unknown }) => opts,
  useNavigate: () => vi.fn(),
  Link: ({ children }: { children: ReactNode }) => <a>{children}</a>,
}));
vi.mock("framer-motion", () => ({
  AnimatePresence: ({ children }: { children: ReactNode }) => <>{children}</>,
  motion: { div: ({ children }: { children: ReactNode }) => <div>{children}</div> },
}));
vi.mock("@/components/Celebration", () => ({ Celebration: () => null }));
vi.mock("@/components/provider/PayoutStep", () => ({ PayoutStep: () => null }));
vi.mock("@/components/provider/ServiceAreaStep", () => ({ ServiceAreaStep: () => null }));

import { Route } from "@/routes/provider/onboarding";
import { runBackInterceptors } from "@/lib/back-interceptor";

const Page = (Route as unknown as { component: () => ReactElement }).component;
const dialog = () => screen.queryByRole("alertdialog", { name: "Leave setup?" });
const pressBack = () => {
  let handled = false;
  act(() => {
    handled = runBackInterceptors();
  });
  return handled;
};

beforeEach(() => {
  // Resumed on the services step, so the picker mounts together with the
  // wizard. That is the order in which the wizard could end up on top.
  window.localStorage.setItem(
    "sc_provider_onboarding_sp-a",
    JSON.stringify({ v: 2, step: 1, name: "Person A", languages: [] }),
  );
});

// FAILURE CAUGHT: back with a category open asking "Leave setup?" (today's
// bug), from the picker's handler missing or sitting below the wizard's.
it("closes the category first; only the next press offers to leave", async () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Page />
    </QueryClientProvider>,
  );
  await userEvent.click(screen.getByRole("button", { name: "Plumber" }));
  expect(screen.getByText("Tap repair")).toBeInTheDocument();

  expect(pressBack()).toBe(true);
  expect(dialog()).not.toBeInTheDocument();
  expect(screen.queryByText("Tap repair")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Plumber" })).toBeInTheDocument();

  expect(pressBack()).toBe(true);
  expect(dialog()).toBeInTheDocument();
});
