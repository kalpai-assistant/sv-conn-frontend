/**
 * SVC-545 F2: `prefers-reduced-motion` read live, not once at mount.
 *
 * framer-motion's `useReducedMotion()` (12.43) puts the media query's value
 * in `useState` at mount and never updates it, so a user who turns on
 * "Remove animations" while a service sheet is open still got autoplay
 * (device pass, 2026-12-24). This hook subscribes to the query instead.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";

type Listener = (e: MediaQueryListEvent) => void;

/** A matchMedia whose reduced-motion answer the test can flip. */
function fakeMatchMedia(initial: boolean) {
  let matches = initial;
  const listeners = new Set<Listener>();
  const mql = (query: string) => ({
    get matches() {
      return query.includes("prefers-reduced-motion: reduce") && matches;
    },
    media: query,
    onchange: null,
    addEventListener: (_: "change", l: Listener) => listeners.add(l),
    removeEventListener: (_: "change", l: Listener) => listeners.delete(l),
  });
  vi.stubGlobal("matchMedia", vi.fn(mql));
  return {
    listeners,
    set(next: boolean) {
      matches = next;
      act(() => listeners.forEach((l) => l({ matches: next } as MediaQueryListEvent)));
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("SVC-545 usePrefersReducedMotion", () => {
  // FAILURE CAUGHT: a read-once hook (framer's behaviour) ignoring the OS
  // setting changing while the component is mounted, in either direction.
  it("follows the media query after mount, on and off", () => {
    const mq = fakeMatchMedia(false);
    const { result } = renderHook(() => usePrefersReducedMotion());
    expect(result.current).toBe(false);
    mq.set(true);
    expect(result.current).toBe(true);
    mq.set(false);
    expect(result.current).toBe(false);
  });

  // FAILURE CAUGHT: the value at mount ignored (e.g. a snapshot that starts
  // at false and only changes on events), so reduced motion at app start
  // still autoplays.
  it("reads the current value at mount", () => {
    fakeMatchMedia(true);
    const { result } = renderHook(() => usePrefersReducedMotion());
    expect(result.current).toBe(true);
  });

  // FAILURE CAUGHT: every sheet open adding a listener that never goes away.
  it("removes its listener on unmount", () => {
    const mq = fakeMatchMedia(false);
    const { unmount } = renderHook(() => usePrefersReducedMotion());
    expect(mq.listeners.size).toBe(1);
    unmount();
    expect(mq.listeners.size).toBe(0);
  });

  // FAILURE CAUGHT: a crash where matchMedia is missing (jsdom, SSR, old
  // WebViews) instead of the no-preference default.
  it("is false without matchMedia", () => {
    vi.stubGlobal("matchMedia", undefined);
    const { result } = renderHook(() => usePrefersReducedMotion());
    expect(result.current).toBe(false);
  });
});
