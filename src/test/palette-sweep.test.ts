/**
 * SVC-523: one colour system. Palette classes (`bg-amber-50`, `text-green-700`
 * …) were a second one, and the ones with no `dark:` twin glared in night
 * mode. `dark:` classes are gone too: the tokens switch on their own.
 *
 * These are the ticket's two acceptance greps, run on every test pass, so a
 * palette or `dark:` class can't creep back before SVC-527's lint rule lands
 * (that rule can replace this file). Same scope as the ticket: `src/`, minus
 * shadcn (`src/components/ui`), the marketing site, tests and stories. Also
 * minus `src/test/`, whose contrast helpers name a theme `dark:` as an object
 * key (an R6 assumption, noted on the PR).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "..", "..");
const SRC = join(ROOT, "src");
const SKIP_DIRS = ["src/components/ui", "src/marketing", "src/test"];

const PALETTE =
  /\b(bg|text|border|ring|from|to|via|fill|stroke|outline|divide|shadow)-(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-[0-9]{2,3}/;
const DARK = /\bdark:/;
const DECORATIVE = "design-rule: decorative tint";

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    const rel = relative(ROOT, path).split(sep).join("/");
    if (statSync(path).isDirectory()) return SKIP_DIRS.includes(rel) ? [] : files(path);
    return /\.(test|stories)\./.test(name) ? [] : [path];
  });
}

function hits(pattern: RegExp, allowed: (line: string) => boolean = () => false): string[] {
  return files(SRC).flatMap((path) =>
    readFileSync(path, "utf8")
      .split(/\r?\n/)
      .flatMap((line, i) =>
        pattern.test(line) && !allowed(line)
          ? [`${relative(ROOT, path).split(sep).join("/")}:${i + 1}: ${line.trim()}`]
          : [],
      ),
  );
}

describe("SVC-523: one colour system in src/", () => {
  // FAILURE CAUGHT: a palette class (`bg-amber-50`, `text-emerald-600`)
  // added or left behind. It bypasses the theme tokens, so it neither follows
  // dark mode nor any later brand change.
  it("uses no palette colour classes, except lines marked decorative", () => {
    expect(hits(PALETTE, (line) => line.includes(DECORATIVE))).toEqual([]);
  });

  // FAILURE CAUGHT: a `dark:` class. The tokens already switch in dark mode,
  // so a `dark:` override is a second, untested dark design (SVC-489 made
  // them all live at once).
  it("uses no dark: classes", () => {
    expect(hits(DARK)).toEqual([]);
  });

  // FAILURE CAUGHT: the walk silently finding nothing (a moved src/ or a
  // wrong root), which would make both tests above pass vacuously.
  it("actually reads the app's source", () => {
    const seen = files(SRC).map((p) => relative(ROOT, p).split(sep).join("/"));
    expect(seen).toContain("src/routes/provider/index.tsx");
    expect(seen).toContain("src/styles.css");
    expect(seen.some((p) => p.startsWith("src/components/ui/"))).toBe(false);
  });
});
