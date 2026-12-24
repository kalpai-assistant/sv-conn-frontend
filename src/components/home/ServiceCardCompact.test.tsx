/**
 * SVC-430 / SVC-544: the picture on a compact service card. A cover photo or
 * bundled art fills the square; without one the placeholder shows the
 * service's own icon_key, else its category's icon (curated slug, then the
 * category's icon_key), else the fallback icon. Never a letter (SVC-544). The
 * rendered svg carries Lucide's `lucide-<name>` class, which is what these
 * assert.
 */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { Service } from "@/lib/mock-data";
import { ServiceCardCompact } from "./ServiceCardCompact";

// SVC-415: the card's price label reads these; no QueryClient in this test.
// SVC-419's tile-tap event has its own suite (useTileComingSoonTap.test.tsx).
vi.mock("@/hooks/useTileComingSoonTap", () => ({ useTileComingSoonTap: () => () => {} }));
vi.mock("@/hooks/useTilePoint", () => ({ useTilePoint: () => null }));
vi.mock("@/hooks/useApi", async (orig) => ({
  ...(await orig<typeof import("@/hooks/useApi")>()),
  useFromPrices: () => ({ data: undefined }),
}));
vi.mock("@/lib/service-sheet-context", () => ({
  useServiceSheet: () => ({ openService: vi.fn(), closeService: vi.fn(), openServiceId: null }),
}));
vi.mock("@/components/service/QuickAddButton", () => ({ QuickAddButton: () => null }));

const SERVICE: Service = {
  id: "s1",
  name: "Basin installation",
  categoryId: "c1",
  categoryName: "Plumber",
  description: "",
  price: 499,
  payout: 0,
  duration: "1 hr",
  variants: [],
};

// The picture box at the top of the card.
const THUMB = "[data-media-thumb]";

const iconClass = (container: HTMLElement) =>
  container.querySelector(`${THUMB} svg`)?.getAttribute("class") ?? "";

describe("ServiceCardCompact placeholder icon", () => {
  it("shows the service's icon_key over its category's icon", () => {
    const { container } = render(
      <ServiceCardCompact service={{ ...SERVICE, iconKey: "drill", categorySlug: "plumber" }} />,
    );
    expect(iconClass(container)).toContain("lucide-drill");
    expect(iconClass(container)).not.toContain("lucide-wrench");
  });

  it("shows the service's icon_key with no category", () => {
    const { container } = render(<ServiceCardCompact service={{ ...SERVICE, iconKey: "fan" }} />);
    expect(iconClass(container)).toContain("lucide-fan");
  });

  it("falls back to the curated category icon without one", () => {
    const { container } = render(
      <ServiceCardCompact service={{ ...SERVICE, iconKey: null, categorySlug: "plumber" }} />,
    );
    expect(iconClass(container)).toContain("lucide-wrench");
  });

  it("uses the category's icon_key for a slug the curated map doesn't cover", () => {
    const { container } = render(
      <ServiceCardCompact
        service={{
          ...SERVICE,
          categorySlug: "water-tank-cleaning",
          categoryIconKey: "shower-head",
        }}
      />,
    );
    expect(iconClass(container)).toContain("lucide-shower-head");
  });

  it("ignores an icon_key this build doesn't know", () => {
    const { container } = render(
      <ServiceCardCompact service={{ ...SERVICE, iconKey: "rocket", categorySlug: "plumber" }} />,
    );
    expect(iconClass(container)).toContain("lucide-wrench");
  });

  // FAILURE CAUGHT (SVC-544): the first-letter fallback ("B") coming back for
  // a service with no media, no icon_key and no known category.
  it("with nothing to go on, draws the branded placeholder, not a letter", () => {
    const { container } = render(<ServiceCardCompact service={SERVICE} />);
    const box = container.querySelector<HTMLElement>(THUMB)!;
    expect(box).toHaveClass("bg-accent", "aspect-square");
    expect(box.querySelector("svg")).toHaveClass("text-primary");
    expect(box.textContent).toBe("");
    // The name is the only place the "B" appears.
    expect(screen.getAllByText(/^B/)).toHaveLength(1);
  });
});

describe("ServiceCardCompact cover (SVC-544)", () => {
  // FAILURE CAUGHT: the card ignoring the cover mapService resolved, so an
  // uploaded photo never reaches the Home rail.
  it("shows the cover photo in the square, with its alt_text", () => {
    const { container } = render(
      <ServiceCardCompact
        service={{
          ...SERVICE,
          cover: { src: "https://cdn.test/sp.webp", alt: "A basin", art: false },
        }}
      />,
    );
    const img = container.querySelector(`${THUMB} img`)!;
    expect(img).toHaveAttribute("src", "https://cdn.test/sp.webp");
    expect(img).toHaveAttribute("alt", "A basin");
  });

  // FAILURE CAUGHT (spec Do 5, Vipul's look): the category subtitle and the
  // duration row staying on the rail tile after the redesign dropped them.
  it("shows the name and price, without the category or duration", () => {
    render(<ServiceCardCompact service={SERVICE} />);
    expect(screen.getByRole("heading", { name: "Basin installation" })).toBeInTheDocument();
    expect(screen.queryByText("Plumber")).toBeNull();
    expect(screen.queryByText("1 hr")).toBeNull();
  });

  // FAILURE CAUGHT (F2, device shots 07 / 12): the "+" wrapper losing its
  // opaque base. QuickAddButton's fill is bg-primary/5, 5 % alpha, so without
  // a bg-card under it a photo shows through and the blue "+" sinks into it.
  // jsdom doesn't paint: this locks the structure the phone pass checked.
  it("puts an opaque card-coloured base under the quick-add over the cover", () => {
    const { container } = render(<ServiceCardCompact service={SERVICE} />);
    const frame = container.querySelector(THUMB)!.parentElement!;
    const slot = frame.querySelector(":scope > .absolute.right-2.top-2");
    expect(slot).not.toBeNull();
    expect(slot).toHaveClass("bg-card", "rounded-lg");
  });
});
