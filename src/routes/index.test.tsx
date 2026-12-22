/**
 * SVC-529: Home's section order and the category grid's place in it. Every
 * section is a marker here; each one's own behaviour has its own tests.
 */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { ComponentType } from "react";

const { marker } = vi.hoisted(() => ({
  marker: (name: string) => () => <div data-section={name} />,
}));

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (opts: unknown) => opts,
}));
vi.mock("@/components/home/LocationBar", () => ({ LocationBar: marker("location") }));
vi.mock("@/components/home/InProgressBookingBanner", () => ({
  InProgressBookingBanner: marker("in-progress"),
}));
vi.mock("@/components/home/SearchBar", () => ({ SearchBar: marker("search") }));
vi.mock("@/components/home/HeroBanner", () => ({ HeroBanner: marker("hero") }));
vi.mock("@/components/home/CategoryGrid", () => ({ CategoryGrid: marker("categories") }));
vi.mock("@/components/home/PromoCarousel", () => ({ PromoCarousel: marker("promos") }));
vi.mock("@/components/home/BookAgainRow", () => ({ BookAgainRow: marker("book-again") }));
vi.mock("@/components/home/PopularSection", () => ({ PopularSection: marker("popular") }));
vi.mock("@/components/TrustStrip", () => ({ TrustStrip: marker("trust") }));
vi.mock("@/hooks/useCartPillVisible", () => ({
  useCartPillVisible: () => false,
  cartPillPagePadding: () => undefined,
}));

import { Route } from "@/routes/index";

const HomePage = (Route as unknown as { component: ComponentType }).component;
const sections = () =>
  [...document.querySelectorAll("[data-section]")].map((el) => el.getAttribute("data-section"));

describe("Home", () => {
  // FAILURE CAUGHT: the category picker left below the hero and trust strip
  // (where only ~2.5 of 7 categories were reachable), or any section drifting
  // from the SVC-529 order.
  it("stacks location, search, categories, hero, trust, promos, book again, popular", () => {
    render(<HomePage />);
    expect(sections()).toEqual([
      "location",
      "in-progress",
      "search",
      "categories",
      "hero",
      "trust",
      "promos",
      "book-again",
      "popular",
    ]);
  });

  // FAILURE CAUGHT: the hard-coded "Services" heading left above the grid.
  it("has no Services heading", () => {
    render(<HomePage />);
    expect(screen.queryByRole("heading", { name: "Services" })).toBeNull();
  });
});
