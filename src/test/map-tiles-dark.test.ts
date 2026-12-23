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

  // FAILURE CAUGHT: the parser matching nothing (a renamed file, a changed
  // comment style), which would let the test above pass vacuously.
  it("actually parses the stylesheet", () => {
    expect(rules.length).toBeGreaterThan(10);
  });
});
