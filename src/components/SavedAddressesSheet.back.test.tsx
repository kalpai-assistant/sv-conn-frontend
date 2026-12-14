/**
 * Android back and the saved-address picker (SVC-550).
 *
 * The picker is the one sheet with things layered on it: the ⋮ actions sheet
 * stacks over it, and the add / edit form replaces it. Back closes whatever is
 * on top, one layer per press.
 */
import { useEffect } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { pushBackInterceptor, runBackInterceptors } from "@/lib/back-interceptor";

vi.mock("@/hooks/useSelectedAddress", () => ({
  useSelectedAddress: () => ({
    addresses: [HOME],
    selected: HOME,
    setSelectedId: vi.fn(),
  }),
}));
vi.mock("@/hooks/useApi", () => ({
  useDeleteAddress: () => ({ mutate: vi.fn(), isPending: false }),
}));
// The form stands in for the real one, which claims back for itself
// (AddAddressSheet.back.test.tsx). Registered with its props as deps, so it
// re-registers whenever the picker re-renders it.
vi.mock("@/components/AddAddressSheet", () => ({
  AddAddressSheet: ({ onClose }: { onClose: () => void }) => {
    useEffect(
      () =>
        pushBackInterceptor(() => {
          onClose();
          return true;
        }),
      [onClose],
    );
    return <div data-testid="add-address-sheet" />;
  },
}));
vi.mock("framer-motion", () => ({
  motion: { div: (props: Record<string, unknown>) => <div {...props} /> },
  useMotionValue: () => ({ set: () => {}, get: () => 0 }),
}));
vi.mock("@/hooks/useLockBodyScroll", () => ({ useLockBodyScroll: vi.fn() }));

const HOME = { id: "a1", label: "home", full: "Lane 7, Karve Nagar, Pune", lat: 18.4, lng: 73.8 };

import { SavedAddressesSheet } from "@/components/SavedAddressesSheet";

/** One back press, flushed so the layer it closes is gone before we look. */
function back(): boolean {
  let handled = false;
  act(() => {
    handled = runBackInterceptors();
  });
  return handled;
}

beforeEach(() => vi.clearAllMocks());

describe("SavedAddressesSheet and the back button", () => {
  it("closes on back without picking an address", () => {
    // FAILURE CAUGHT: no interceptor, so back pops Home / the cart under the
    // open picker; or a fix that "closes" by picking the selected address.
    const onClose = vi.fn();
    const onPick = vi.fn();
    render(<SavedAddressesSheet onClose={onClose} onPick={onPick} />);

    expect(back()).toBe(true);
    expect(onClose).toHaveBeenCalledOnce();
    expect(onPick).not.toHaveBeenCalled();
  });

  it("closes only the actions sheet on top, even after the picker re-renders", async () => {
    // FAILURE CAUGHT: the picker re-registers on a re-render (every caller
    // passes an inline onClose) and lands above the ⋮ sheet, so back closes
    // the whole stack instead of the top layer.
    const onClose = vi.fn();
    const { rerender } = render(<SavedAddressesSheet onClose={() => onClose()} onPick={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: /options for home address/i }));
    rerender(<SavedAddressesSheet onClose={() => onClose()} onPick={vi.fn()} />);

    expect(back()).toBe(true);
    expect(screen.queryByRole("dialog", { name: /actions for home address/i })).toBeNull();
    expect(onClose).not.toHaveBeenCalled();

    expect(back()).toBe(true);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("back on the add form returns to the picker; a second back closes it", async () => {
    // FAILURE CAUGHT: back on the form closes the whole picker (the user loses
    // their place), or the picker does not claim back again once it is
    // showing, so the second press pops the route.
    const onClose = vi.fn();
    render(<SavedAddressesSheet onClose={onClose} onPick={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: /add new address/i }));
    expect(screen.getByTestId("add-address-sheet")).toBeTruthy();

    expect(back()).toBe(true);
    expect(screen.queryByTestId("add-address-sheet")).toBeNull();
    expect(screen.getByRole("dialog", { name: "Saved addresses" })).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();

    expect(back()).toBe(true);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("over the location gate (not dismissible), back passes through as it does on the gate", () => {
    // FAILURE CAUGHT: back over the gate offers the escape the sheet withholds
    // (closing it), or is swallowed so the user cannot even leave the app.
    const onClose = vi.fn();
    render(<SavedAddressesSheet dismissible={false} onClose={onClose} onPick={vi.fn()} />);

    expect(back()).toBe(false);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("lets go once it unmounts", () => {
    const { unmount } = render(<SavedAddressesSheet onClose={vi.fn()} onPick={vi.fn()} />);
    unmount();
    expect(back()).toBe(false);
  });
});
