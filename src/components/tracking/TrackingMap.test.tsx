/**
 * SVC-524: the customer tracking map's pin follows the theme.
 *
 * FAILURE CAUGHT: the pin painted in a hard-coded brand blue (hex or rgba),
 * or in a value read once in JS, keeps the light-mode blue in dark mode. The pin must name the theme tokens, which the browser resolves
 * live when the OS theme flips (the token swap is a media query on :root).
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
  it("paints the customer pin from the theme tokens, not literal colours", () => {
    render(<TrackingMap lat={12.97} lng={77.59} enRoute />);
    const icon = screen.getByTestId("marker").getAttribute("data-icon-html") ?? "";
    expect(icon).toContain("var(--primary)");
    expect(icon).toContain("var(--primary-foreground)");
    expect(icon).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|\bwhite\b/i);
  });
});
