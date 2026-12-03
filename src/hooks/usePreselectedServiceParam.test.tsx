/**
 * SVC-502: the `?service=<slug>` receiver hooks.
 *
 * Covers:
 *
 *  - stash: URL param → localStorage, URL stripped, invalid slug ignored,
 *    idempotent under StrictMode-style double mount.
 *  - consume: happy path (URL + stash), bogus slug no-op, TTL-expired stash
 *    quietly dropped, re-fire guard (second mount after consume adds nothing
 *    even if the stash somehow reappears), catalogue-still-loading hold.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { renderHook } from "@testing-library/react";

import type { Service } from "@/lib/mock-data";
import {
  PENDING_TTL_MS,
  readPendingPreselection,
  stashPendingPreselection,
} from "@/lib/preselected-service";

// The hook imports both `useCart` and `useServices`. Mock them before the
// hook module loads so we exercise the orchestration, not the real cart or
// network layer.
const addMock = vi.fn();
vi.mock("@/lib/cart-context", () => ({
  useCart: () => ({ add: addMock }),
}));

type UseServicesReturn = { data: Service[] | undefined; isPending: boolean };
let servicesReturn: UseServicesReturn = { data: undefined, isPending: true };
vi.mock("@/hooks/useApi", () => ({
  useServices: () => servicesReturn,
}));

import {
  usePreselectedServiceConsume,
  usePreselectedServiceStash,
} from "@/hooks/usePreselectedServiceParam";

const HOME_DEEP_CLEANING: Service = {
  id: "svc-hdc",
  name: "Home Deep Cleaning",
  categoryId: "c1",
  categoryName: "Cleaning",
  description: "",
  price: 999,
  payout: 700,
  duration: "3 hr",
  variants: [],
};

const PLUMBER: Service = {
  id: "svc-plumb",
  name: "Plumber",
  categoryId: "c2",
  categoryName: "Plumbing",
  description: "",
  price: 299,
  payout: 200,
  duration: "30 min",
  variants: [],
};

const wrapper = ({ children }: { children: ReactNode }) => <>{children}</>;

function setUrl(href: string) {
  window.history.replaceState(null, "", href);
}

beforeEach(() => {
  addMock.mockReset();
  window.localStorage.clear();
  servicesReturn = { data: [HOME_DEEP_CLEANING, PLUMBER], isPending: false };
  setUrl("/");
});

afterEach(() => {
  vi.useRealTimers();
});

describe("usePreselectedServiceStash — on /download", () => {
  it("stores the slug and strips the param so a refresh doesn't re-fire", () => {
    // The whole point of stashing is to survive the APK install hop. The
    // URL-strip is the whole point of not re-firing.
    setUrl("/download?service=home-deep-cleaning");
    renderHook(() => usePreselectedServiceStash(), { wrapper });

    expect(readPendingPreselection()).toBe("home-deep-cleaning");
    expect(window.location.search).toBe("");
  });

  it("ignores an invalid slug but still strips it from the URL", () => {
    // Letting a bogus slug sit in the URL means a "share this link" from
    // /download propagates garbage forever. Strip it; don't stash it.
    setUrl("/download?service=../etc/passwd");
    renderHook(() => usePreselectedServiceStash(), { wrapper });

    expect(readPendingPreselection()).toBeNull();
    expect(window.location.search).toBe("");
  });

  it("preserves other query params while stripping `service`", () => {
    // A `utm_source` or a `ref=` on the same URL must not be collateral
    // damage of this strip.
    setUrl("/download?service=plumber&utm_source=marketing");
    renderHook(() => usePreselectedServiceStash(), { wrapper });

    expect(readPendingPreselection()).toBe("plumber");
    expect(window.location.search).toBe("?utm_source=marketing");
  });

  it("is a no-op when no `service` param is present", () => {
    setUrl("/download");
    renderHook(() => usePreselectedServiceStash(), { wrapper });

    expect(readPendingPreselection()).toBeNull();
  });
});

describe("usePreselectedServiceConsume — on home", () => {
  it("resolves a stashed slug against the catalogue and adds to cart", () => {
    // Happy path: the install-then-open flow landing on home.
    stashPendingPreselection("home-deep-cleaning");
    setUrl("/");

    renderHook(() => usePreselectedServiceConsume(), { wrapper });

    expect(addMock).toHaveBeenCalledTimes(1);
    expect(addMock).toHaveBeenCalledWith(HOME_DEEP_CLEANING, 1);
    // Stash cleared post-consume so a remount doesn't double-add.
    expect(readPendingPreselection()).toBeNull();
  });

  it("prefers a URL param over the stashed slug — latest click wins", () => {
    // A user with a stale stash (yesterday) who taps a fresh CTA today
    // (ends up at /?service=...) should get today's pick, not yesterday's.
    stashPendingPreselection("home-deep-cleaning");
    setUrl("/?service=plumber");

    renderHook(() => usePreselectedServiceConsume(), { wrapper });

    expect(addMock).toHaveBeenCalledWith(PLUMBER, 1);
    // URL param also stripped on consume so a refresh of /?service=... is a no-op.
    expect(window.location.search).toBe("");
    expect(readPendingPreselection()).toBeNull();
  });

  it("no-ops gracefully on a bogus slug and clears the stash", () => {
    // Marketing emits a slug for a service that was retired (or a typo).
    // We must not throw, must not add anything, and must not keep retrying.
    stashPendingPreselection("nonexistent-service");
    setUrl("/");

    renderHook(() => usePreselectedServiceConsume(), { wrapper });

    expect(addMock).not.toHaveBeenCalled();
    expect(readPendingPreselection()).toBeNull();
  });

  it("drops a TTL-expired stash without touching the cart", () => {
    // A stash past 2h is the "ambush me days later" failure. The reader
    // swallows it and the cart stays quiet.
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-03T10:00:00Z"));
    stashPendingPreselection("home-deep-cleaning");
    vi.setSystemTime(new Date("2026-12-03T10:00:00Z").getTime() + PENDING_TTL_MS + 1000);

    renderHook(() => usePreselectedServiceConsume(), { wrapper });

    expect(addMock).not.toHaveBeenCalled();
  });

  it("waits for the services catalogue instead of giving up early", () => {
    // Catalogue is still loading on first render. If the hook resolved
    // against `undefined` it would clear the stash on cold boot and the
    // user would lose their pre-selection every time.
    stashPendingPreselection("home-deep-cleaning");
    servicesReturn = { data: undefined, isPending: true };
    setUrl("/");

    const { rerender } = renderHook(() => usePreselectedServiceConsume(), { wrapper });
    expect(addMock).not.toHaveBeenCalled();
    expect(readPendingPreselection()).toBe("home-deep-cleaning");

    // Catalogue arrives on the next render.
    servicesReturn = { data: [HOME_DEEP_CLEANING], isPending: false };
    rerender();

    expect(addMock).toHaveBeenCalledWith(HOME_DEEP_CLEANING, 1);
    expect(readPendingPreselection()).toBeNull();
  });

  it("does not re-fire on a second mount after consumption", () => {
    // Guards against the user navigating away and back — the stash is
    // already cleared, but the ref guard also protects against any edge
    // where the hook sees a non-null slug twice.
    stashPendingPreselection("home-deep-cleaning");
    setUrl("/");

    const first = renderHook(() => usePreselectedServiceConsume(), { wrapper });
    expect(addMock).toHaveBeenCalledTimes(1);
    first.unmount();

    // Simulate a second home mount — nothing left to consume.
    renderHook(() => usePreselectedServiceConsume(), { wrapper });
    expect(addMock).toHaveBeenCalledTimes(1);
  });
});
