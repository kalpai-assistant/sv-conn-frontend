/**
 * SVC-548: the service sheet's Reviews section, from real data or not at all.
 *
 * The snippet comes from the cached `GET /services` list (the only route that
 * carries it); the "★ 4.8 · 1.2k reviews" summary from the cached detail (the
 * only route with the rating). The backend gates both at 10 reviews; the app
 * adds no threshold of its own.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { ReviewSnippet, Service } from "@/lib/mock-data";

let services: Service[] | undefined;
let detail: { ratingAverage: number | null; ratingCount: number | null } | undefined;

vi.mock("@/hooks/useApi", () => ({
  useServices: () => ({ data: services }),
  useServiceDetail: () => ({ data: detail }),
}));

import { ReviewSnippetsSection } from "@/components/service/ReviewSnippetsSection";

const DAY = 24 * 60 * 60 * 1000;
const SNIPPET: ReviewSnippet = {
  text: "Spotless kitchen, on time.",
  reviewerFirstName: "Meera",
  createdAt: new Date(Date.now() - 3 * DAY).toISOString(),
};

const service = (snippet: ReviewSnippet | null, id = "s1"): Service => ({
  id,
  name: "Kitchen deep cleaning",
  categoryId: "c1",
  categoryName: "Cleaning",
  description: "",
  price: 999,
  payout: 800,
  duration: "2 hrs",
  variants: [],
  reviewSnippet: snippet,
});

beforeEach(() => {
  services = [service(SNIPPET), service(null, "other")];
  detail = { ratingAverage: 4.8, ratingCount: 1234 };
});

const renderSection = (id = "s1") => render(<ReviewSnippetsSection serviceId={id} />);

describe("SVC-548 ReviewSnippetsSection", () => {
  // FAILURE CAUGHT: an empty "Reviews" heading or an empty state on every
  // service below the backend's 10-review gate (all of beta today).
  it("no snippet → renders nothing at all", () => {
    services = [service(null)];
    const { container } = renderSection();
    expect(container).toBeEmptyDOMElement();
  });

  it("a service missing from the list → nothing", () => {
    const { container } = renderSection("not-cached");
    expect(container).toBeEmptyDOMElement();
  });

  // FAILURE CAUGHT: the real snippet not reaching the section (or another
  // service's snippet showing).
  it("snippet present → heading, summary and one card with name, date and text", () => {
    renderSection();
    const heading = screen.getByRole("heading", { name: "Reviews" });
    expect(heading.className).toMatch(/text-base font-semibold/);
    expect(screen.getByText("4.8 · 1.2k reviews")).toBeInTheDocument();
    expect(screen.getByText("Meera")).toBeInTheDocument();
    expect(screen.getByText("3 days ago")).toBeInTheDocument();
    expect(screen.getByText("Spotless kitchen, on time.")).toBeInTheDocument();
    expect(screen.getAllByRole("article")).toHaveLength(1);
  });

  // FAILURE CAUGHT: "★ 0.0 · 0 reviews" or "NaN" while the detail is loading
  // or when it carries no rating. R6: the summary is omitted, the card stays.
  it.each([
    ["still loading", undefined],
    ["no rating", { ratingAverage: null, ratingCount: null }],
  ])("detail %s → no summary, the card still renders", (_label, d) => {
    detail = d;
    const { container } = renderSection();
    expect(screen.getByRole("heading", { name: "Reviews" })).toBeInTheDocument();
    expect(screen.getByText("Spotless kitchen, on time.")).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/reviews|0\.0|NaN/);
  });

  // FAILURE CAUGHT: a deleted reviewer (SVC-367) rendering an empty name.
  it("a reviewer without a name → the fallback label", () => {
    services = [service({ ...SNIPPET, reviewerFirstName: null })];
    renderSection();
    expect(screen.getByText("Customer")).toBeInTheDocument();
  });

  // FAILURE CAUGHT: a second, app-side review threshold. The snippet's
  // presence is the only gate; the backend's 10 is the threshold.
  it("no threshold of its own: a low count still renders, a high count without a snippet doesn't", () => {
    detail = { ratingAverage: 4.5, ratingCount: 3 };
    const low = renderSection();
    expect(screen.getByText("Spotless kitchen, on time.")).toBeInTheDocument();
    low.unmount();

    services = [service(null)];
    detail = { ratingAverage: 4.9, ratingCount: 500 };
    const { container } = renderSection();
    expect(container).toBeEmptyDOMElement();
  });

  // FAILURE CAUGHT: the SVC-392 placeholders coming back.
  it("no placeholder copy: no 'Illustrative', no placeholder reviewer names", () => {
    const { container } = renderSection();
    expect(container.textContent).not.toMatch(/illustrative|priya|rohan|anita/i);
  });
});

// FAILURE CAUGHT: the placeholder array or label surviving anywhere in the
// sheet's code (a dead import, a second copy). Scoped to the sheet's own
// folders so unrelated copy elsewhere (marketing) can't trip it. Names are
// matched only as string literals, so prose in a doc comment doesn't count.
describe("SVC-548 no placeholder reviews in the service sheet code", () => {
  const ROOTS = ["src/components/service", "src/hooks"];
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) return files(path);
      return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
    });

  it("has no 'Illustrative', no PLACEHOLDER_REVIEWS, no placeholder names as strings", () => {
    const offenders = ROOTS.flatMap(files).filter((path) =>
      /illustrative|PLACEHOLDER_REVIEWS|["'`](Priya|Rohan|Anita)["'`]/i.test(
        readFileSync(path, "utf8"),
      ),
    );
    expect(offenders).toEqual([]);
  });
});
