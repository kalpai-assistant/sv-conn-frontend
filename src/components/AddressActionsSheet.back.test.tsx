/**
 * Android back closes the Edit / Delete sheet rather than leaving the route
 * under it (SVC-550).
 *
 * FAILURE CAUGHT: the sheet registers no back interceptor, so back goes to the
 * router and pops /addresses (or Profile) out from under the open sheet.
 */
import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { AddressActionsSheet } from "@/components/AddressActionsSheet";
import { runBackInterceptors } from "@/lib/back-interceptor";

vi.mock("@/hooks/useLockBodyScroll", () => ({ useLockBodyScroll: vi.fn() }));

const ADDRESS = { id: "a1", label: "home", full: "Lane 7, Karve Nagar, Pune" };

describe("AddressActionsSheet and the back button", () => {
  it("closes on back, and neither edits nor deletes", () => {
    const onClose = vi.fn();
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    render(
      <AddressActionsSheet
        address={ADDRESS}
        onEdit={onEdit}
        onDelete={onDelete}
        onClose={onClose}
      />,
    );

    expect(runBackInterceptors()).toBe(true);
    expect(onClose).toHaveBeenCalledOnce();
    expect(onEdit).not.toHaveBeenCalled();
    expect(onDelete).not.toHaveBeenCalled();
  });

  it("lets go once it unmounts", () => {
    const { unmount } = render(
      <AddressActionsSheet
        address={ADDRESS}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    unmount();
    expect(runBackInterceptors()).toBe(false);
  });
});
