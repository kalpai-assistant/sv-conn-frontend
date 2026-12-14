/**
 * Android back closes the add / edit address sheet rather than leaving the
 * route under it (SVC-550). Reproduced on a device: Profile → Saved Addresses
 * → Add New Address → back landed on /profile.
 *
 * FAILURE CAUGHT: the sheet registers no back interceptor, so back pops the
 * route; or a fix that saves on back; or one that holds back during a save
 * when the sheet's X and backdrop still close it then.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { runBackInterceptors } from "@/lib/back-interceptor";

const addAddress = vi.fn();
const updateAddress = vi.fn();
const pending = { value: false };

vi.mock("@/hooks/useApi", () => ({
  useAddAddress: () => ({ mutateAsync: addAddress, isPending: pending.value }),
  useUpdateAddress: () => ({ mutateAsync: updateAddress, isPending: false }),
}));
vi.mock("@/hooks/useLockBodyScroll", () => ({ useLockBodyScroll: vi.fn() }));
vi.mock("@/hooks/useSelectedAddress", () => ({
  useSelectedAddress: () => ({ selected: undefined, setSelectedId: vi.fn() }),
}));
vi.mock("@/lib/auth-context", () => ({
  useAuth: () => ({ user: { id: "u1", name: "Test", phone: "+910000000000" } }),
}));
vi.mock("./MapPicker", () => ({ MapPicker: () => <div data-testid="map-picker" /> }));
vi.mock("framer-motion", () => ({
  motion: { div: (props: Record<string, unknown>) => <div {...props} /> },
}));

import { AddAddressSheet } from "@/components/AddAddressSheet";

const EDITING = { id: "addr-1", label: "home", full: "Karve Nagar, Pune" };

beforeEach(() => {
  vi.clearAllMocks();
  pending.value = false;
});

describe("AddAddressSheet and the back button", () => {
  it("closes on back from the map step without saving", () => {
    const onClose = vi.fn();
    render(<AddAddressSheet onClose={onClose} />);

    expect(runBackInterceptors()).toBe(true);
    expect(onClose).toHaveBeenCalledOnce();
    expect(addAddress).not.toHaveBeenCalled();
  });

  it("closes on back from the edit form without saving", () => {
    const onClose = vi.fn();
    render(<AddAddressSheet editing={EDITING} onClose={onClose} />);

    expect(runBackInterceptors()).toBe(true);
    expect(onClose).toHaveBeenCalledOnce();
    expect(updateAddress).not.toHaveBeenCalled();
  });

  it("still closes while a save is in flight, as the X does", () => {
    pending.value = true;
    const onClose = vi.fn();
    render(<AddAddressSheet onClose={onClose} />);

    expect(runBackInterceptors()).toBe(true);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("lets go once it unmounts", () => {
    const { unmount } = render(<AddAddressSheet onClose={vi.fn()} />);
    unmount();
    expect(runBackInterceptors()).toBe(false);
  });
});
