/**
 * Admin brand-colour contrast, read straight from admin/src/styles.css.
 *
 * Admin copies the consumer app's tokens, including the dark-mode block, so it
 * inherited the same failure: dark `--primary` oklch(0.6 0.2 262) under white
 * labels measured 4.08:1, and primary text on cards 4.25:1 (SVC-514). One
 * token is both the button fill and the `text-primary` colour; no single
 * lightness with white labels clears both, so dark uses a lighter primary with
 * dark labels, as the app does (src/styles.css, #347).
 *
 * Self-contained on purpose: admin is its own package with its own tsconfig,
 * so it doesn't import the app's copy of this maths (src/styles.contrast.test.ts).
 * CSS Color 4 OKLCH → linear sRGB, then WCAG 2 relative luminance; it agrees
 * with Chrome on a real device to within 0.04.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// admin's vitest runs from admin/ (jsdom gives import.meta.url an http scheme).
const css = readFileSync(resolve(process.cwd(), "src/styles.css"), "utf8");

type Oklch = [number, number, number];
type Tokens = Map<string, Oklch>;

function tokens(block: string): Tokens {
  const out: Tokens = new Map();
  for (const m of block.matchAll(/--([\w-]+):\s*oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)/g)) {
    out.set(m[1], [Number(m[2]), Number(m[3]), Number(m[4])]);
  }
  return out;
}

/** The body of the first `{ … }` at or after `start`, braces balanced; "" when absent. */
function blockAfter(start: number): string {
  if (start < 0) return "";
  const open = css.indexOf("{", start);
  let depth = 0;
  for (let i = open; i >= 0 && i < css.length; i++) {
    if (css[i] === "{") depth++;
    if (css[i] === "}" && --depth === 0) return css.slice(open + 1, i);
  }
  return "";
}

// Matched as real rule starts (`… {` at a line start), never as text: the
// file's comments quote these selectors.
const light = tokens(blockAfter(css.search(/^:root\s*\{/m)));
const media = css.search(/^@media \(prefers-color-scheme: dark\)\s*\{/m);
const darkAt = media < 0 ? -1 : css.slice(media).search(/^\s+:root\s*\{/m);
const dark = tokens(darkAt < 0 ? "" : blockAfter(media + darkAt));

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
  ["dark (OS)", dark],
] as const)("admin %s: primary contrast", (_theme, t) => {
  // FAILURE CAUGHT: the test passing vacuously after a refactor of
  // admin/src/styles.css (block renamed, tokens moved to hex or var()).
  it("finds every token it checks", () => {
    for (const name of NEEDED) expect(t.has(name), `--${name}`).toBe(true);
  });

  // FAILURE CAUGHT: admin's dark primary buttons at 4.08:1 (white on 0.6).
  it("button labels on --primary clear 4.5:1", () => {
    expect(contrast(t.get("primary-foreground")!, t.get("primary")!)).toBeGreaterThanOrEqual(4.5);
  });

  // FAILURE CAUGHT: fixing the buttons by darkening --primary, which sinks
  // `text-primary` on admin's dark cards, tables and chips below AA.
  it.each(SURFACES)("text-primary on --%s clears 4.5:1", (surface) => {
    expect(contrast(t.get("primary")!, t.get(surface)!)).toBeGreaterThanOrEqual(4.5);
  });
});
