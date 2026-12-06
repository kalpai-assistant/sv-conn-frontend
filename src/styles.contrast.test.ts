/**
 * Brand-colour contrast, read straight from the theme tokens the builds ship.
 *
 * `--primary` does two jobs: it is the fill behind `--primary-foreground`
 * (every primary button) and the colour of `text-primary` on every surface.
 * Both must clear WCAG AA (4.5:1) in light and in dark. The dark value once
 * shipped at 4.08:1 for button labels and 4.25:1 for primary text on cards,
 * under a comment claiming it cleared AA. Nobody measured it until a device
 * pass did. This test measures it on every edit, for the app (styles.css) and
 * for eazyserv.com, whose marketing-theme.css overrides those tokens in its own
 * light and dark blocks (SVC-514).
 *
 * The maths is the CSS Color 4 OKLCH → OKLab → linear sRGB conversion and the
 * WCAG 2 relative-luminance formula. It agrees with Chrome on a real device to
 * within 0.04 (4.08 vs 4.06 measured, 6.41 vs 6.38).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// vitest runs from the repo root (jsdom gives import.meta.url an http scheme).
const read = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");
const app = read("src/styles.css");
const marketing = read("src/marketing/marketing-theme.css");

type Oklch = [number, number, number];
type Tokens = Map<string, Oklch>;

/** The `--name: oklch(L C H)` declarations inside one `{ … }` block. */
function tokens(block: string): Tokens {
  const out: Tokens = new Map();
  for (const m of block.matchAll(/--([\w-]+):\s*oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)/g)) {
    out.set(m[1], [Number(m[2]), Number(m[3]), Number(m[4])]);
  }
  return out;
}

/** The body of the first `{ … }` at or after `start`, braces balanced; "" when absent. */
function blockAfter(css: string, start: number): string {
  if (start < 0) return "";
  const open = css.indexOf("{", start);
  let depth = 0;
  for (let i = open; i >= 0 && i < css.length; i++) {
    if (css[i] === "{") depth++;
    if (css[i] === "}" && --depth === 0) return css.slice(open + 1, i);
  }
  return "";
}

/** A top-level rule's tokens, by its selector at the start of a line. */
const rule = (css: string, selector: RegExp) => tokens(blockAfter(css, css.search(selector)));

/**
 * The tokens of the rule `inner` inside `@media (prefers-color-scheme: dark) { … }`.
 * Both are matched as real rule starts (`… {` at a line start), never as text:
 * the theme files quote these selectors in their comments.
 */
function darkMediaRule(css: string, inner: RegExp): Tokens {
  const media = css.search(/^@media \(prefers-color-scheme: dark\)\s*\{/m);
  if (media < 0) return new Map();
  const at = css.slice(media).search(inner);
  return tokens(at < 0 ? "" : blockAfter(css, media + at));
}

/** Later layers win, as in the cascade the browser applies. */
const layer = (...ts: Tokens[]): Tokens => new Map(ts.flatMap((t) => [...t]));

const appLight = rule(app, /^:root\s*\{/m);
const appDark = darkMediaRule(app, /^\s+:root\s*\{/m);
const mkRoot = rule(marketing, /^:root\s*\{/m);
const mkLight = rule(marketing, /^\.light\s*\{/m);
const mkDark = rule(marketing, /^\.dark\s*\{/m);
const mkOsDark = darkMediaRule(marketing, /^\s+:root:not\(\.light\)\s*\{/m);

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

// Each entry is what one real page resolves to: the blocks the cascade applies,
// and the block whose own declarations must be present (so a renamed selector
// can't leave the test reading only the layers underneath it).
const THEMES = [
  ["app, light", appLight, appLight],
  ["app, dark (OS)", appDark, appDark],
  ["eazyserv.com, light (OS)", layer(appLight, mkRoot), mkRoot],
  ["eazyserv.com, .light toggle", layer(appLight, mkRoot, mkLight), mkLight],
  ["eazyserv.com, .dark toggle", layer(appLight, appDark, mkRoot, mkDark), mkDark],
  ["eazyserv.com, dark (OS)", layer(appLight, appDark, mkRoot, mkOsDark), mkOsDark],
] as const;

describe.each(THEMES)("%s: primary contrast", (_theme, t, own) => {
  // FAILURE CAUGHT: the test passing vacuously after a refactor of a theme
  // file (block renamed, tokens moved to hex or var()), so it no longer reads
  // the values the page actually ships.
  it("finds the block and every token it checks", () => {
    expect(own.size, "the block's own declarations").toBeGreaterThan(0);
    for (const name of NEEDED) expect(t.has(name), `--${name}`).toBe(true);
  });

  // FAILURE CAUGHT: a primary button whose label fails AA, as the dark
  // white-on-oklch(0.6 0.2 262) pair did at 4.08:1 (app, then eazyserv.com).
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
