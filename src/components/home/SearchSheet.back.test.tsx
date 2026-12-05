/**
 * SVC-508 item 11 · Android back closes the customer search screen.
 *
 * Driven through the real back-interceptor stack. `runBackInterceptors` is
 * what main.mobile.tsx's single backButton listener calls before the router;
 * true means the router (and app exit) is never reached.
 */
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Service } from "@/lib/mock-data";
import { pushBackInterceptor, runBackInterceptors } from "@/lib/back-interceptor";

const SERVICE: Service = {
  id: "svc-1",
  name: "Basin installation",
  categoryId: "c1",
  categoryName: "Plumber",
  description: "Fix a basin",
  price: 499,
  payout: 0,
  duration: "1 hr",
  variants: [],
};

const { openService } = vi.hoisted(() => ({ openService: vi.fn() }));
vi.mock("@/hooks/useTileComingSoonTap", () => ({ useTileComingSoonTap: () => () => {} }));
vi.mock("@/hooks/useTilePoint", () => ({ useTilePoint: () => null }));
vi.mock("@/hooks/useApi", () => ({
  useFromPrices: () => ({ data: undefined }),
  useServices: () => ({ data: [SERVICE], isLoading: false }),
}));
vi.mock("@/lib/service-sheet-context", () => ({
  useServiceSheet: () => ({ openService, closeService: vi.fn(), openServiceId: null }),
}));
vi.mock("@/hooks/useLockBodyScroll", () => ({ useLockBodyScroll: vi.fn() }));

import { SearchSheet } from "./SearchSheet";

const back = () => {
  let handled = false;
  act(() => {
    handled = runBackInterceptors();
  });
  return handled;
};

const cleanups: Array<() => void> = [];
afterEach(() => {
  cleanups.splice(0).forEach((fn) => fn());
  openService.mockReset();
});

describe("SearchSheet and Android back", () => {
  // Catches: the device-pass observation itself. Back with search open went
  // to the router (Home's "exit app?") instead of closing search.
  it("back with search open closes it and goes no further", () => {
    const onClose = vi.fn();
    const { unmount } = render(<SearchSheet onClose={onClose} />);
    cleanups.push(unmount);

    expect(back()).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  // Catches: a stale interceptor outliving the sheet and swallowing every
  // later back press on Home (back would seem dead).
  it("closing search unregisters it", () => {
    const onClose = vi.fn();
    const { unmount } = render(<SearchSheet onClose={onClose} />);
    unmount();

    expect(back()).toBe(false);
    expect(onClose).not.toHaveBeenCalled();
  });

  // Catches: the wrong layer closing. A result tap closes search and opens
  // the service sheet (SVC-290), so the next back must close only the sheet,
  // never re-run a closed search's handler.
  it("after a result opens the service sheet, back closes only the sheet", async () => {
    const closeSheet = vi.fn();
    openService.mockImplementation(() => {
      cleanups.push(pushBackInterceptor(() => (closeSheet(), true)));
    });
    const searchClosed = vi.fn();
    function Harness() {
      const [open, setOpen] = useState(true);
      return open ? (
        <SearchSheet
          onClose={() => {
            searchClosed();
            setOpen(false);
          }}
        />
      ) : null;
    }
    const { unmount } = render(<Harness />);
    cleanups.push(unmount);

    await userEvent.type(screen.getByPlaceholderText("Search for services..."), "basin");
    await userEvent.click(await screen.findByText("Basin installation"));
    expect(searchClosed).toHaveBeenCalledTimes(1);

    expect(back()).toBe(true);
    expect(closeSheet).toHaveBeenCalledTimes(1);
    expect(searchClosed).toHaveBeenCalledTimes(1);
  });

  // Catches: search re-registering on every render (SearchBar passes an
  // inline onClose) and so jumping above a layer opened on top of it; and a
  // stale onClose being called after the prop changed.
  it("a layer opened above search keeps back, even after search re-renders", () => {
    const first = vi.fn();
    const { rerender, unmount } = render(<SearchSheet onClose={first} />);
    cleanups.push(unmount);
    const closeDialog = vi.fn();
    const popDialog = pushBackInterceptor(() => (closeDialog(), true));

    const latest = vi.fn();
    rerender(<SearchSheet onClose={latest} />);

    expect(back()).toBe(true);
    expect(closeDialog).toHaveBeenCalledTimes(1);
    expect(latest).not.toHaveBeenCalled();

    popDialog();
    expect(back()).toBe(true);
    expect(latest).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
  });
});
