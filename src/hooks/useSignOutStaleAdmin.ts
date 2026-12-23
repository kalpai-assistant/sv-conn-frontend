/**
 * The app has no admin screens: admins use the admin console, which signs in
 * with email + password + TOTP (SVC-422). The app's old phone-OTP admin login
 * is gone from the backend (410). A session still stored with role=admin is
 * signed out once, so it lands on the normal sign-in screen.
 *
 * Returns true while such a session is present, so the caller can show
 * sign-in instead of the consumer home for the frame before logout lands.
 * logout clears the user, which turns this false, so it cannot loop.
 */
import { useEffect } from "react";

export function useSignOutStaleAdmin(
  isAuthenticated: boolean,
  role: string | null | undefined,
  logout: () => void,
): boolean {
  const isStaleAdmin = isAuthenticated && role === "admin";
  useEffect(() => {
    if (isStaleAdmin) logout();
  }, [isStaleAdmin, logout]);
  return isStaleAdmin;
}
