/**
 * SVC-545 F2: `prefers-reduced-motion: reduce`, read live.
 *
 * framer-motion's `useReducedMotion()` (12.43) keeps the value it read at
 * mount and never re-renders on a change, so a user who turns on "Remove
 * animations" while a service sheet is open still got autoplay. This hook
 * subscribes to the media query instead.
 *
 * False without `matchMedia` (SSR, jsdom), as framer's hook is. Scoped to the
 * service-sheet banner for now: the SVC-544 cards and other callers still use
 * framer's read-once value.
 */
import { useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

function query(): MediaQueryList | null {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return null;
  return window.matchMedia(QUERY) ?? null;
}

function subscribe(onChange: () => void): () => void {
  const mql = query();
  if (!mql || typeof mql.addEventListener !== "function") return () => {};
  mql.addEventListener("change", onChange);
  return () => {
    if (typeof mql.removeEventListener === "function") mql.removeEventListener("change", onChange);
  };
}

const getSnapshot = () => !!query()?.matches;
const getServerSnapshot = () => false;

export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
