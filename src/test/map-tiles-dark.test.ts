/**
 * Map tiles in dark mode (SVC-552).
 *
 * All three maps (customer tracking, the address picker, the provider's job
 * strip) draw plain OSM raster tiles, which stay light in dark mode. One CSS
 * rule darkens them: a filter on Leaflet's tile pane, under the `.dark` class
 * SVC-489 sets on `<html>`. Pins (with their white halos), the route line,
 * popups and the attribution live in sibling panes and controls, so a filter
 * on the tile pane cannot reach them; a filter anywhere higher up would
 * invert them too. jsdom does not apply CSS, so this reads the stylesheet.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(process.cwd(), "src/styles.css"), "utf8").replace(
  /\/\*[\s\S]*?\*\//g,
  "",
);

/** Innermost rules (`selector { body }`), selectors normalised to one space. */
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({
  selector: selector.trim().replace(/\s+/g, " "),
  body,
}));
const filtered = rules.filter((r) => /(^|[;\s])filter\s*:/.test(r.body));

describe("dark map tiles (SVC-552)", () => {
  // FAILURE CAUGHT: the rule deleted or its selector renamed, so the tiles
  // go back to a bright map inside a dark screen.
  it("darkens the tile pane under .dark", () => {
    const rule = filtered.find((r) => r.selector === ".dark .leaflet-tile-pane");
    expect(rule?.body).toMatch(/invert\(/);
  });

  // FAILURE CAUGHT: the filter moved up to the container or map pane (or
  // onto a marker / overlay / popup pane or a control), which inverts the
  // pins, their white halos, the route line and the attribution too.
  it("filters nothing in Leaflet but the tile pane", () => {
    const leaflet = filtered.filter((r) => r.selector.includes("leaflet"));
    expect(leaflet.map((r) => r.selector)).toEqual([".dark .leaflet-tile-pane"]);
  });

  // FAILURE CAUGHT (device pass, F1): Leaflet's own container background
  // (light grey) showing through the sub-pixel gaps between darkened tiles
  // as light seams, and as a light flash before tiles load.
  it("gives the map container a dark token background under .dark", () => {
    const rule = rules.find((r) => r.selector === ".dark .leaflet-container");
    expect(rule?.body).toMatch(/background-color:\s*var\(--background\)/);
  });

  // FAILURE CAUGHT (device pass, F2): the attribution chip left as Leaflet's
  // 80 % white over now-dark tiles, where its links measured ~3.4:1. On the
  // card token with the primary token for links it reads ≥ 4.5:1 (the pair
  // styles.contrast.test.ts pins in dark).
  it("puts the attribution on the card, muted and primary tokens under .dark", () => {
    const chip = rules.find(
      (r) => r.selector === ".dark .leaflet-container .leaflet-control-attribution",
    );
    expect(chip?.body).toMatch(/background-color:\s*var\(--card\)/);
    expect(chip?.body).toMatch(/(^|[;\s])color:\s*var\(--muted-foreground\)/);
    const link = rules.find(
      (r) => r.selector === ".dark .leaflet-container .leaflet-control-attribution a",
    );
    expect(link?.body).toMatch(/(^|[;\s])color:\s*var\(--primary\)/);
  });

  // FAILURE CAUGHT: the parser matching nothing (a renamed file, a changed
  // comment style), which would let the test above pass vacuously.
  it("actually parses the stylesheet", () => {
    expect(rules.length).toBeGreaterThan(10);
  });
});
