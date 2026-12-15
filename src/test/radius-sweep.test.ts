/**
 * SVC-526: four radii only. Cards and tiles `rounded-xl`, controls
 * `rounded-lg`, chips/pills/badges/avatars `rounded-full`, sheets, dialogs and
 * floating elements `rounded-2xl`. Plain `rounded`, `-sm`, `-md` and `-3xl`
 * (directional variants too) are gone from `src/`.
 *
 * SVC-527's lint rule covers `-sm`/`-md`/`-3xl` in `.tsx` only. This sweep
 * also covers `.ts` class maps and the bare `rounded` (and `rounded-t` …),
 * which the lint has no pattern for. Same scope as the ticket's acceptance
 * grep: `src/` minus shadcn (`src/components/ui`), the marketing site, tests,
 * stories and `src/test/`. Comments are stripped first, because the prose
 * says "rounded corners" and "backgrounded" all over.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "..", "..");
const SRC = join(ROOT, "src");
const SKIP_DIRS = ["src/components/ui", "src/marketing", "src/test"];
// Generated from the OpenAPI spec; its doc comments are backend prose.
const SKIP_FILES = ["src/types/api.ts", "src/routeTree.gen.ts"];

// A radius class that is bare (`rounded`, `rounded-t`) or banned
// (`rounded-md`, `rounded-b-3xl`). `rounded-lg`, `rounded-t-2xl`,
// `rounded-full` and `rounded-none` don't match: the lookahead refuses a
// following `-` or word character. No lookbehind (see feedback: iOS 15).
const BANNED_RADIUS = /(^|[^\w-])rounded(-[trbl]{1,2})?(-(sm|md|3xl))?(?=$|[^\w-])/;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    const rel = relative(ROOT, path).split(sep).join("/");
    if (statSync(path).isDirectory()) return SKIP_DIRS.includes(rel) ? [] : files(path);
    if (SKIP_FILES.includes(rel) || !/\.(ts|tsx|css)$/.test(name)) return [];
    return /\.(test|stories)\./.test(name) ? [] : [path];
  });
}

/** The source with comments blanked out, newlines kept so line numbers hold. */
function code(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "))
    .replace(/(^|\s)\/\/.*$/gm, "$1");
}

function hits(): string[] {
  return files(SRC).flatMap((path) =>
    code(readFileSync(path, "utf8"))
      .split(/\r?\n/)
      .flatMap((line, i) =>
        BANNED_RADIUS.test(line)
          ? [`${relative(ROOT, path).split(sep).join("/")}:${i + 1}: ${line.trim()}`]
          : [],
      ),
  );
}

describe("SVC-526: four radii in src/", () => {
  // FAILURE CAUGHT: a plain `rounded`, or a `rounded-sm/-md/-3xl` (any side),
  // added back in a .tsx or a .ts class map. It's a fifth radius the spec
  // doesn't have, and the .ts copy or the bare form slips past SVC-527's lint.
  it("uses no plain, -sm, -md or -3xl radius", () => {
    expect(hits()).toEqual([]);
  });

  // FAILURE CAUGHT: the pattern going blind (a regex edit that stops
  // matching), which would make the test above pass vacuously.
  it("recognises the banned forms and lets the four spec radii through", () => {
    for (const bad of ["rounded", "rounded-md", "rounded-t-3xl", "rounded-tl-sm", "rounded-l"]) {
      expect(BANNED_RADIUS.test(`"p-2 ${bad} text-sm"`), bad).toBe(true);
    }
    for (const ok of ["rounded-lg", "rounded-xl", "rounded-2xl", "rounded-t-2xl", "rounded-full"]) {
      expect(BANNED_RADIUS.test(`"p-2 ${ok} text-sm"`), ok).toBe(false);
    }
  });

  // FAILURE CAUGHT: the walk silently finding nothing (a moved src/ or a
  // wrong root), which would also make the first test pass vacuously.
  it("actually reads the app's source", () => {
    const seen = files(SRC).map((p) => relative(ROOT, p).split(sep).join("/"));
    expect(seen).toContain("src/routes/bookings.tsx");
    expect(seen).toContain("src/lib/job-status.ts");
    expect(seen.some((p) => p.startsWith("src/components/ui/"))).toBe(false);
  });
});
