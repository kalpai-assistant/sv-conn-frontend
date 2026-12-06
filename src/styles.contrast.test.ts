/**
 * Brand-colour contrast, read straight from the theme tokens in styles.css.
 *
 * `--primary` does two jobs: it is the fill behind `--primary-foreground`
 * (every primary button) and the colour of `text-primary` on every surface.
 * Both must clear WCAG AA (4.5:1) in light and in dark. The dark value once
 * shipped at 4.08:1 for button labels and 4.25:1 for primary text on cards,
 * under a comment claiming it cleared AA. Nobody measured it until a device
 * pass did. This test measures it on every edit.
 *
 * The maths is the CSS Color 4 OKLCH → OKLab → linear sRGB conversion and
 * the WCAG 2 relative-luminance formula. It agrees with Chrome on a real
 * device to within 0.03 (4.08 vs 4.06 measured, 6.27 vs 6.30).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// vitest runs from the repo root (jsdom gives import.meta.url an http scheme).
const css = readFileSync(resolve(process.cwd(), "src/styles.css"), "utf8");

type Oklch = [number, number, number];

/** The `--name: oklch(L C H)` declarations inside one `{ … }` block. */
function tokens(block: string): Map<string, Oklch> {
  const out = new Map<string, Oklch>();
  for (const m of block.matchAll(/--([\w-]+):\s*oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)/g)) {
    out.set(m[1], [Number(m[2]), Number(m[3]), Number(m[4])]);
  }
  return out;
}

/** The body of the first `{ … }` after `start`, braces balanced. */
function blockAfter(start: number): string {
  const open = css.indexOf("{", start);
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    if (css[i] === "{") depth++;
    if (css[i] === "}" && --depth === 0) return css.slice(open + 1, i);
  }
  return "";
}

const light = tokens(blockAfter(css.search(/^:root\s*\{/m)));
// The dark tokens live in `@media (prefers-color-scheme: dark) { :root { … } }`.
const darkMediaAt = css.indexOf("@media (prefers-color-scheme: dark)");
const darkRootAt = darkMediaAt < 0 ? -1 : css.indexOf(":root", darkMediaAt);
const dark = tokens(darkRootAt < 0 ? "" : blockAfter(darkRootAt));

function relativeLuminance([L, C, h]: Oklch): number {
  const a = C * Math.cos((h * Math.PI) / 180);
  const b = C * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((c) => Math.min(1, Math.max(0, c)));
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

function contrast(fg: Oklch, bg: Oklch): number {
  const [hi, lo] = [relativeLuminance(fg), relativeLuminance(bg)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const SURFACES = ["background", "card", "popover", "muted", "secondary", "accent"];
const NEEDED = ["primary", "primary-foreground", ...SURFACES];

describe.each([
  ["light", light],
  ["dark", dark],
] as const)("%s theme: primary contrast", (_theme, t) => {
  // FAILURE CAUGHT: the test passing vacuously after a refactor of
  // styles.css (block renamed, tokens moved to hex or var()), so it no
  // longer reads the values the app actually ships.
  it("finds every token it checks", () => {
    for (const name of NEEDED) expect(t.has(name), `--${name}`).toBe(true);
  });

  // FAILURE CAUGHT: a primary button whose label fails AA, as the dark
  // white-on-oklch(0.6 0.2 262) pair did at 4.08:1.
  it("button labels on --primary clear 4.5:1", () => {
    const ratio = contrast(t.get("primary-foreground")!, t.get("primary")!);
    expect(ratio).toBeGreaterThanOrEqual(4.5);
  });

  // FAILURE CAUGHT: fixing the buttons by darkening --primary, which sinks
  // `text-primary` on dark cards and chips below AA (0.6 was already 4.25:1
  // on --card and 3.35:1 on --accent).
  it.each(SURFACES)("text-primary on --%s clears 4.5:1", (surface) => {
    const ratio = contrast(t.get("primary")!, t.get(surface)!);
    expect(ratio).toBeGreaterThanOrEqual(4.5);
  });
});
