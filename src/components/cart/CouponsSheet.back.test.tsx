/**
 * Android back closes the coupons sheet rather than leaving the cart (SVC-550).
 *
 * FAILURE CAUGHT: the sheet registers no back interceptor, so back pops /cart
 * out from under it; or a fix that holds back while a code is validating,
 * when the sheet's own X and backdrop still close it then.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { runBackInterceptors } from "@/lib/back-interceptor";

const validate = { mutateAsync: vi.fn(), isPending: false };

vi.mock("@/hooks/useCoupons", () => ({
  useAvailableCoupons: () => ({ data: [], isLoading: false }),
  useValidateCoupon: () => validate,
}));
vi.mock("@/hooks/useLockBodyScroll", () => ({ useLockBodyScroll: vi.fn() }));

import { CouponsSheet } from "@/components/cart/CouponsSheet";

function renderSheet(overrides: Partial<Parameters<typeof CouponsSheet>[0]> = {}) {
  const props = {
    cartSubtotal: 999,
    currentCode: null,
    onApplied: vi.fn(),
    onRemoved: vi.fn(),
    onClose: vi.fn(),
    ...overrides,
  };
  return { props, ...render(<CouponsSheet {...props} />) };
}

beforeEach(() => {
  vi.clearAllMocks();
  validate.isPending = false;
  validate.mutateAsync.mockReset();
});

describe("CouponsSheet and the back button", () => {
  it("closes on back without applying or removing a code", () => {
    const { props } = renderSheet({ currentCode: "WELCOME50" });

    expect(runBackInterceptors()).toBe(true);
    expect(props.onClose).toHaveBeenCalledOnce();
    expect(props.onApplied).not.toHaveBeenCalled();
    expect(props.onRemoved).not.toHaveBeenCalled();
  });

  it("still closes while a code is validating, as the X does", () => {
    validate.isPending = true;
    validate.mutateAsync.mockReturnValue(new Promise(() => {}));
    const { props } = renderSheet({ initialCode: "WELCOME50" });

    expect(runBackInterceptors()).toBe(true);
    expect(props.onClose).toHaveBeenCalledOnce();
    expect(props.onApplied).not.toHaveBeenCalled();
  });

  it("lets go once it unmounts", () => {
    const { unmount } = renderSheet();
    unmount();
    expect(runBackInterceptors()).toBe(false);
  });
});
