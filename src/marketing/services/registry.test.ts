/**
 * Service registry smoke tests (SVC-502).
 *
 * Failure modes locked by each test:
 *   1. Adding a slug to `service-meta.ts` without wiring a lazy component
 *      in `registry.ts` — `SERVICES` throws at module load, so a missing
 *      import is caught at `npm test`, not in production.
 *   2. `getServiceBySlug` returning something for an unknown slug — a
 *      bogus URL must 404, not render a stale neighbour's page.
 *   3. `SERVICES` losing a shipped slug — regression guard against someone
 *      removing an entry from `service-meta.ts` while the home-grid still
 *      carries the slug.
 */
import { describe, expect, it } from "vitest";

import { SERVICE_META } from "./service-meta";
import { SERVICES, getServiceBySlug } from "./registry";

describe("service registry", () => {
  it("has one entry per meta row — a missing lazy component throws at load", () => {
    // SERVICES is built eagerly in registry.ts; the throw happens when
    // this test file imports it. Reaching here means every slug in
    // SERVICE_META has a matching COMPONENTS entry.
    expect(SERVICES.map((s) => s.slug)).toEqual(SERVICE_META.map((m) => m.slug));
  });

  it("returns the service for a known slug", () => {
    const got = getServiceBySlug("plumbing");
    expect(got).toBeDefined();
    expect(got?.slug).toBe("plumbing");
    expect(got?.name).toBe("Plumbing");
  });

  it("returns undefined for an unknown slug — bogus /services/<slug> must 404", () => {
    expect(getServiceBySlug("definitely-not-a-service")).toBeUndefined();
  });

  it("carries all six SVC-502 shipped slugs — regression guard for home-grid linkage", () => {
    const expected = [
      "home-deep-cleaning",
      "ac-service",
      "appliance-repair",
      "plumbing",
      "electrical",
      "salon",
    ];
    for (const slug of expected) {
      expect(getServiceBySlug(slug), `missing shipped slug: ${slug}`).toBeDefined();
    }
  });
});
