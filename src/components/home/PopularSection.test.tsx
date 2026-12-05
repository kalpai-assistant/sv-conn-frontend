/**
 * SVC-508 (Vipul, Q3): Home's "Most booked" rail and the category page list
 * only what's available at the customer's address. The real filter
 * (useAvailableServices → hideComingSoon) runs; the data hooks are faked and
 * the cards are plain names, since only which services show matters here.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { Service } from "@/lib/mock-data";

type Row = { service_id: string; from_price: number | null; served: boolean };

let services: Service[];
let fromPrices: Row[] | undefined;

vi.mock("@/hooks/useApi", () => ({
  useServices: () => ({ data: services, isLoading: false, isError: false, refetch: vi.fn() }),
  useCategories: () => ({ data: [] }),
  useFromPrices: () => ({ data: fromPrices }),
}));
vi.mock("@/hooks/useTilePoint", () => ({ useTilePoint: () => ({ lat: 12.97, lng: 77.59 }) }));
vi.mock("@/components/home/ServiceCardCompact", () => ({
  ServiceCardCompact: ({ service }: { service: Service }) => <div data-card>{service.name}</div>,
}));
vi.mock("@/components/ServiceCard", () => ({
  ServiceCard: ({ service }: { service: Service }) => <div data-card>{service.name}</div>,
}));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (opts: unknown) => opts,
  Link: () => null,
  useNavigate: () => vi.fn(),
}));

import { PopularSection } from "@/components/home/PopularSection";
import { ServicesUnderCategory } from "@/routes/category.$slug";

const svc = (n: number): Service => ({
  id: `s${n}`,
  name: `Service ${n}`,
  categoryId: "c1",
  categoryName: "Cleaning",
  description: "",
  price: 499,
  payout: 400,
  duration: "1 hr",
  variants: [],
});
const comingSoon = (id: string): Row => ({ service_id: id, from_price: null, served: false });
const offline = (id: string): Row => ({ service_id: id, from_price: null, served: true });
const cards = () => [...document.querySelectorAll("[data-card]")].map((c) => c.textContent);
const CATEGORY = { id: "c1", name: "Cleaning", slug: "cleaning" } as never;

beforeEach(() => {
  services = Array.from({ length: 10 }, (_, i) => svc(i + 1));
  fromPrices = undefined;
});

describe("Most booked rail", () => {
  // FAILURE CAUGHT: the filter applied after the 8-card cap, so hiding two
  // services leaves a short rail although two more are available; or
  // "No pros online right now" (offline) hidden with them.
  it("fills the rail from what's available, leaving Coming soon out", () => {
    fromPrices = [comingSoon("s1"), comingSoon("s2"), offline("s3")];
    render(<PopularSection />);
    expect(cards()).toEqual([3, 4, 5, 6, 7, 8, 9, 10].map((n) => `Service ${n}`));
  });

  // FAILURE CAUGHT: hiding before the data is in (no address, loading,
  // failed), which would empty Home for the customers we can't place.
  it("shows everything without availability data", () => {
    render(<PopularSection />);
    expect(cards()).toHaveLength(8);
  });

  // FAILURE CAUGHT: an empty rail with "No services yet", which reads as a
  // broken catalogue rather than "nothing near you".
  it("says nothing is bookable nearby when every service is Coming soon", () => {
    services = [svc(1), svc(2)];
    fromPrices = [comingSoon("s1"), comingSoon("s2")];
    render(<PopularSection />);
    expect(screen.getByText("Nothing bookable near you yet")).toBeInTheDocument();
    expect(screen.queryByText("No services yet")).toBeNull();
  });
});

describe("category page list", () => {
  // FAILURE CAUGHT: the category page still listing services no SP covers.
  it("leaves Coming soon out and keeps offline", () => {
    services = [svc(1), svc(2), svc(3)];
    fromPrices = [comingSoon("s1"), offline("s2")];
    render(<ServicesUnderCategory category={CATEGORY} />);
    expect(cards()).toEqual(["Service 2", "Service 3"]);
  });

  // FAILURE CAUGHT: a category whose services are all uncovered here showing
  // "No cleaning services yet" (it has some, just not here) or a blank page.
  it("shows the in-your-area empty state when everything is Coming soon", () => {
    services = [svc(1)];
    fromPrices = [comingSoon("s1")];
    render(<ServicesUnderCategory category={CATEGORY} />);
    expect(screen.getByText("No cleaning services in your area yet")).toBeInTheDocument();
    expect(screen.queryByText("No cleaning services yet")).toBeNull();
  });
});
