/**
 * The `pressable` utility in styles.css (SVC-526 F3).
 *
 * FAILURE CAUGHT:
 * - the prefers-reduced-motion reset is dropped, so users who asked the OS for
 *   less motion still get every card shrinking under their finger;
 * - the transition list loses the colour properties. `pressable` replaces
 *   `transition-colors` on the cards it is put on, so the hover/press colour
 *   fade would silently turn into a snap;
 * - the press itself (scale 0.98 over 150 ms) is edited away while the class
 *   stays on 20 call sites, which then do nothing.
 *
 * Read from the source: jsdom has no layout, no :active and no media queries,
 * so rendering cannot observe any of this. The device pass checks the feel.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(process.cwd(), "src", "styles.css"), "utf8");

/** The body of `@utility pressable { … }`, braces balanced. */
function utilityBody(name: string): string {
  const start = css.indexOf(`@utility ${name} {`);
  expect(start, `@utility ${name} exists`).toBeGreaterThanOrEqual(0);
  let depth = 0;
  for (let i = css.indexOf("{", start); i < css.length; i++) {
    if (css[i] === "{") depth++;
    if (css[i] === "}" && --depth === 0) return css.slice(start, i + 1);
  }
  throw new Error("unbalanced braces");
}

describe("pressable utility", () => {
  const body = utilityBody("pressable");
  const reduced = body.slice(body.indexOf("@media (prefers-reduced-motion: reduce)"));

  it("scales to 0.98 while pressed, over 150 ms", () => {
    expect(body).toMatch(/&:active\s*\{\s*scale:\s*0\.98;/);
    expect(body).toMatch(/transition-duration:\s*150ms;/);
    expect(body).toMatch(/transition-property:[^;]*\bscale\b/);
  });

  it("keeps the colour transitions it replaces transition-colors for", () => {
    const property = body.match(/transition-property:([^;]*);/)?.[1] ?? "";
    for (const p of ["color", "background-color", "border-color"]) {
      expect(property.split(",").map((s) => s.trim())).toContain(p);
    }
  });

  it("has no scale and no transition under prefers-reduced-motion", () => {
    expect(body).toContain("@media (prefers-reduced-motion: reduce)");
    expect(reduced).toMatch(/transition-property:\s*none;/);
    expect(reduced).toMatch(/&:active\s*\{\s*scale:\s*none;/);
  });
});
