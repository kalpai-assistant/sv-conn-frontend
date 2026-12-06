/**
 * Colour-contrast maths for tests that read the shipped theme tokens
 * (styles.contrast.test.ts, PromoCarousel.contrast.test.tsx; SVC-514).
 *
 * CSS Color 4 OKLCH → OKLab → linear sRGB, then WCAG 2 relative luminance.
 * Alpha is composited the way browsers paint it: in gamma-encoded sRGB. It
 * agrees with Chrome on a real device to within 0.04 (4.08 vs 4.06 measured,
 * 6.41 vs 6.38). admin/ has its own copy, being a separate package.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

export type Oklch = [number, number, number];
export type Tokens = Map<string, Oklch>;
/** Linear-light sRGB, each channel 0–1. */
type Rgb = [number, number, number];

/** A repo file, read from the root vitest runs in (jsdom's import.meta.url is http). */
export const readRepoFile = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");

/** The `--name: oklch(L C H)` declarations inside one `{ … }` block. */
export function tokens(block: string): Tokens {
  const out: Tokens = new Map();
  for (const m of block.matchAll(/--([\w-]+):\s*oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)/g)) {
    out.set(m[1], [Number(m[2]), Number(m[3]), Number(m[4])]);
  }
  return out;
}

/** The body of the first `{ … }` at or after `start`, braces balanced; "" when absent. */
export function blockAfter(css: string, start: number): string {
  if (start < 0) return "";
  const open = css.indexOf("{", start);
  let depth = 0;
  for (let i = open; i >= 0 && i < css.length; i++) {
    if (css[i] === "{") depth++;
    if (css[i] === "}" && --depth === 0) return css.slice(open + 1, i);
  }
  return "";
}

/** A top-level rule's tokens, by its selector matched as a real rule start. */
export const rule = (css: string, selector: RegExp): Tokens =>
  tokens(blockAfter(css, css.search(selector)));

/**
 * The tokens of the rule `inner` inside `@media (prefers-color-scheme: dark) { … }`.
 * Both are matched as real rule starts (`… {` at a line start), never as text:
 * the theme files quote these selectors in their comments.
 */
export function darkMediaRule(css: string, inner: RegExp): Tokens {
  const media = css.search(/^@media \(prefers-color-scheme: dark\)\s*\{/m);
  if (media < 0) return new Map();
  const at = css.slice(media).search(inner);
  return tokens(at < 0 ? "" : blockAfter(css, media + at));
}

/** Later layers win, as in the cascade the browser applies. */
export const layer = (...ts: Tokens[]): Tokens => new Map(ts.flatMap((t) => [...t]));

/** The app's own light and OS-dark tokens (src/styles.css). */
export function appThemes(): { light: Tokens; dark: Tokens } {
  const css = readRepoFile("src/styles.css");
  return { light: rule(css, /^:root\s*\{/m), dark: darkMediaRule(css, /^\s+:root\s*\{/m) };
}

function toLinear([L, C, h]: Oklch): Rgb {
  const a = C * Math.cos((h * Math.PI) / 180);
  const b = C * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((c) => Math.min(1, Math.max(0, c))) as Rgb;
}

const encode = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
const decode = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

/** A colour that is already painted: an opaque token, or one composited over another. */
export type Paint = Rgb;

export const paint = (c: Oklch): Paint => toLinear(c);

/** `top` at `alpha` painted over `under`, blended in gamma-encoded sRGB as browsers do. */
export function over(top: Paint, alpha: number, under: Paint): Paint {
  return top.map((t, i) => decode(alpha * encode(t) + (1 - alpha) * encode(under[i]))) as Rgb;
}

const luminance = ([r, g, b]: Paint) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** WCAG 2 contrast ratio between two painted colours. */
export function contrastOf(a: Paint, b: Paint): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** WCAG 2 contrast ratio between two opaque tokens. */
export const contrast = (fg: Oklch, bg: Oklch): number => contrastOf(paint(fg), paint(bg));
