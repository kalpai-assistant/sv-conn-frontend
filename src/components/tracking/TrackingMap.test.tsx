/**
 * SVC-524: the customer tracking map's pin follows the theme.
 *
 * FAILURE CAUGHT: the pin painted in a hard-coded brand blue (hex or rgba),
 * or in a value read once in JS, keeps the light-mode blue in dark mode. The
 * blue must be the theme token, which the browser resolves live when the OS
 * theme flips (the token swap is a media query on :root).
 *
 * FAILURE CAUGHT (SVC-524 review): a "tokenise everything" pass moves the
 * white halo to a theme token, which goes dark in dark mode. The OSM tiles
 * stay light in both themes, so the pin turns into a dark blot on a light map.
 */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("react-leaflet", () => ({
  MapContainer: ({ children }: React.PropsWithChildren) => <div data-testid="map">{children}</div>,
  TileLayer: () => <div data-testid="tiles" />,
  Marker: ({ icon }: { icon?: { html?: string } }) => (
    <div data-testid="marker" data-icon-html={icon?.html} />
  ),
  useMap: () => ({ setView: () => undefined, getZoom: () => 15 }),
}));

// Hand divIcon's options back as the icon, so the Marker exposes its HTML.
vi.mock("leaflet", () => ({
  divIcon: (options: { html: string }) => options,
}));

vi.mock("leaflet/dist/leaflet.css", () => ({}));

import { TrackingMap } from "@/components/tracking/TrackingMap";

describe("TrackingMap", () => {
  const pinHtml = () => {
    render(<TrackingMap lat={12.97} lng={77.59} enRoute />);
    return screen.getByTestId("marker").getAttribute("data-icon-html") ?? "";
  };

  it("paints the customer pin's blue from the theme token, not a literal colour", () => {
    const icon = pinHtml();
    expect(icon).toContain("var(--primary)");
    expect(icon).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
  });

  it("keeps the white halo that separates the pin from the light tiles", () => {
    // The halo is the outer disc: the first background.
    expect(pinHtml().match(/background:\s*([^;]+);/)?.[1]).toBe("white");
  });

  // FAILURE CAUGHT: Leaflet's own z-indexes (200 to 1000) escape the map and
  // paint it over dialogs and the page's top bar. jsdom can't see painting:
  // this only pins the class, and the phone check is the real proof.
  it("keeps the map's layers inside its own wrapper", () => {
    render(<TrackingMap lat={12.97} lng={77.59} />);
    expect(screen.getByTestId("map").parentElement).toHaveClass("isolate");
  });
});
