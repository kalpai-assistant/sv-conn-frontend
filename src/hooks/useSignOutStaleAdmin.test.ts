/**
 * The app's admin screens are gone (their phone-OTP login is 410 on the
 * backend). These lock the one thing left: a stored role=admin session is
 * signed out exactly once and never again, and no other role is touched.
 */
import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useSignOutStaleAdmin } from "./useSignOutStaleAdmin";

describe("useSignOutStaleAdmin", () => {
  it("signs out a stored admin session once, and stops when the user is cleared (no loop)", () => {
    const logout = vi.fn();
    const { result, rerender } = renderHook(
      ({ auth, role }: { auth: boolean; role: string | null }) =>
        useSignOutStaleAdmin(auth, role, logout),
      { initialProps: { auth: true, role: "admin" as string | null } },
    );
    expect(result.current).toBe(true);
    expect(logout).toHaveBeenCalledTimes(1);

    // A re-render while logout is still landing must not call it again.
    rerender({ auth: true, role: "admin" });
    expect(logout).toHaveBeenCalledTimes(1);

    // logout cleared the user: the sign-in screen, and no further calls.
    rerender({ auth: false, role: null });
    expect(result.current).toBe(false);
    rerender({ auth: false, role: null });
    expect(logout).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["a consumer", true, "consumer"],
    ["a provider", true, "provider"],
    ["nobody signed in", false, null],
  ])("leaves %s alone", (_name, auth, role) => {
    const logout = vi.fn();
    const { result } = renderHook(() => useSignOutStaleAdmin(auth, role, logout));
    expect(result.current).toBe(false);
    expect(logout).not.toHaveBeenCalled();
  });
});
