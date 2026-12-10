/**
 * The type scale holds (SVC-525).
 *
 * The app allows five text sizes: text-2xl, text-xl, text-base, text-sm and
 * text-xs. There is one exception, the BottomNav cart badge at 11 px. Before
 * this ticket there were 52 one-off sizes, some as small as 9 px. Until SVC-527
 * adds the lint rule, this test is the only thing that stops a new
 * `text-[10px]` from landing. It runs the ticket's own grep over the same
 * files: src/ minus shadcn (`components/ui`), the marketing site and tests.
 *
 * FAILURE CAUGHT: a new arbitrary text size such as `text-[10px]`, a `text-lg`
 * that sits between two steps of the scale, or a second `text-3xl` that
 * competes with the SP earnings total.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { globSync } from "tinyglobby";

const SRC = join(process.cwd(), "src");

const files = globSync(["**/*.{ts,tsx}"], {
  cwd: SRC,
  ignore: ["components/ui/**", "marketing/**", "**/*.test.{ts,tsx}", "routeTree.gen.ts"],
});

/** Every `file:line: match` of a pattern, so a failure names the offender. */
function hits(pattern: RegExp): string[] {
  const out: string[] = [];
  for (const file of files) {
    readFileSync(join(SRC, file), "utf8")
      .split("\n")
      .forEach((line, i) => {
        for (const m of line.matchAll(pattern)) out.push(`${file}:${i + 1}: ${m[0]}`);
      });
  }
  return out;
}

describe("the type scale", () => {
  it("scans the app's source", () => {
    expect(files.length).toBeGreaterThan(100);
  });

  it("has no arbitrary text size except the BottomNav cart badge", () => {
    // The ticket's grep: text-[Npx] or text-[N.Nrem].
    expect(hits(/text-\[[0-9.]+(px|rem)\]/g)).toEqual([
      expect.stringMatching(/^components\/BottomNav\.tsx:\d+: text-\[11px\]$/),
    ]);
  });

  it("has no text-lg, which sits between Title and Heading", () => {
    expect(hits(/\btext-lg\b/g)).toEqual([]);
  });

  it("keeps text-3xl for the SP earnings total only", () => {
    expect(hits(/\btext-3xl\b/g)).toEqual([
      expect.stringMatching(/^routes\/provider\/payouts\.tsx:\d+: text-3xl$/),
    ]);
  });
});
