/**
 * Android back closes the slot picker rather than leaving the cart (SVC-550).
 *
 * FAILURE CAUGHT: the sheet registers no back interceptor, so back pops /cart
 * out from under the open picker; or a fix that "closes" by picking a slot.
 */
import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { SlotPickerSheet } from "@/components/cart/SlotPickerSheet";
import { runBackInterceptors } from "@/lib/back-interceptor";

vi.mock("@/hooks/useLockBodyScroll", () => ({ useLockBodyScroll: vi.fn() }));

describe("SlotPickerSheet and the back button", () => {
  it("closes on back without picking a slot", () => {
    const onClose = vi.fn();
    const onSelect = vi.fn();
    render(<SlotPickerSheet onSelect={onSelect} onClose={onClose} />);

    expect(runBackInterceptors()).toBe(true);
    expect(onClose).toHaveBeenCalledOnce();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("lets go once it unmounts", () => {
    const { unmount } = render(<SlotPickerSheet onSelect={vi.fn()} onClose={vi.fn()} />);
    unmount();
    expect(runBackInterceptors()).toBe(false);
  });
});
