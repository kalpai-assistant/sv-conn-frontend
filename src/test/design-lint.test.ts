/**
 * SVC-527: the design rule in eslint.config.js. `no-restricted-syntax`, at
 * error, on `src/**\/*.tsx` minus shadcn, marketing, tests and stories, bans
 * palette classes, `dark:`, arbitrary text sizes, hex colours, the
 * sm/md/3xl radii, `uppercase`, `tracking-wide*` (SVC-527 F2) and any
 * `shadow*` class outside sm/lg/xl/none (SVC-549) in any
 * string or template literal. The only way past it is
 * `// eslint-disable-next-line no-restricted-syntax -- design-rule: <reason>`
 * with reason `badge` or `decorative tint`.
 *
 * Runs the repo's real config through ESLint's Node API on fixture strings
 * with made-up file paths, so the scope globs are exercised too.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { ESLint } from "eslint";
import { beforeAll, describe, expect, it } from "vitest";

const ROOT = join(__dirname, "..", "..");
const RULE = "no-restricted-syntax";
const MESSAGE = "Use a theme token / type step / radius from the UI/UX spec (SVC-517).";

let eslint: ESLint;
beforeAll(() => {
  eslint = new ESLint({ cwd: ROOT });
});

/** The design-rule errors for `code` linted as if it lived at `path`. */
async function designErrors(code: string, path = "src/routes/__fixture.tsx") {
  const [result] = await eslint.lintText(code, { filePath: join(ROOT, path) });
  const fatal = result.messages.filter((m) => m.fatal);
  expect(fatal, "fixture must parse").toEqual([]);
  return result.messages.filter((m) => m.ruleId === RULE);
}

const jsx = (className: string) => `export const A = () => <div className="${className}" />;\n`;

describe("SVC-527: design lint rule", () => {
  // FAILURE CAUGHT: the ticket's acceptance line. An arbitrary text size in a
  // route lints clean, so the type scale (SVC-525) erodes one screen at a time.
  it('fails className="text-[10px]" in src/routes, as an error with the spec message', async () => {
    const errors = await designErrors(jsx("text-[10px]"));
    expect(errors).toHaveLength(1);
    // Severity 2 = error. At "warn", `eslint .` (no --max-warnings) exits 0
    // and CI stays green on every violation.
    expect(errors[0].severity).toBe(2);
    expect(errors[0].message).toBe(MESSAGE);
  }, 60_000);

  // FAILURE CAUGHT: one of the seven patterns typo'd or dropped from the
  // config, which reopens that class of violation without any test noticing.
  it.each([
    ["palette class", "bg-amber-50"],
    ["dark: variant", "dark:bg-card"],
    ["arbitrary text size", "text-[11px]"],
    ["hex colour", "#1957D2"],
    ["banned radius", "rounded-md"],
    ["banned directional radius", "rounded-t-3xl"],
    ["all-caps label", "uppercase"],
    ["wide letter-spacing", "tracking-wide"],
    ["wider letter-spacing", "tracking-wider"],
    ["widest letter-spacing", "tracking-widest"],
  ])("fails a %s (%s)", async (_, cls) => {
    expect(await designErrors(jsx(`p-2 ${cls}`))).toHaveLength(1);
  });

  // FAILURE CAUGHT: selectors narrowed to JSX attributes, so a class built in
  // cn(), a ternary, an object map (toneClass) or a template slips through.
  it.each([
    [
      "cn() argument",
      `import { cn } from "@/lib/utils";\nexport const a = cn("p-2", "bg-amber-50");\n`,
    ],
    ["ternary branch", `export const a = (x: boolean) => (x ? "rounded-md" : "p-2");\n`],
    ["object-map value", `export const toneClass = { warn: "text-amber-700" };\n`],
    ["template head", "export const a = (x: string) => `rounded-md ${x}`;\n"],
    ["template tail", "export const a = (x: string) => `${x} dark:text-white`;\n"],
  ])("fails a banned class in a %s", async (_, code) => {
    expect(await designErrors(code)).toHaveLength(1);
  });

  // FAILURE CAUGHT: an over-broad pattern that fails the spec's own classes
  // (tone tints, the five type steps, the four radii), so every screen goes
  // red and someone disables the rule.
  it("passes the spec's tokens, type steps and radii", async () => {
    const spec = [
      "bg-primary/10 text-primary border-primary/30 bg-success text-success-foreground",
      "bg-warning/10 text-destructive text-muted-foreground ring-ring",
      "text-2xl text-xl text-base text-sm text-xs tabular-nums",
      "rounded-xl rounded-lg rounded-full rounded-2xl rounded-t-2xl rounded-none",
      "h-[85vh] max-w-[7rem] shadow-sm shadow-xl",
      // Not the F2 ban: normal letter-spacing and the case resets.
      "tracking-tight tracking-normal normal-case font-medium",
    ].join(" ");
    expect(await designErrors(jsx(spec))).toEqual([]);
  });

  // FAILURE CAUGHT: the one sanctioned exception not working where it's
  // used. The BottomNav badge's disable sits inside a JSX attribute list,
  // on the line before `className`; if the parser drops that comment the
  // badge fails lint and someone widens the disable.
  it("passes a design-rule: badge disable placed inside a JSX attribute list", async () => {
    const code = [
      "export const Badge = () => (",
      "  <span",
      '    aria-hidden="true"',
      "    // eslint-disable-next-line no-restricted-syntax -- design-rule: badge",
      '    className="rounded-full text-[11px]"',
      "  />",
      ");",
      "",
    ].join("\n");
    expect(await designErrors(code)).toEqual([]);
  });

  // FAILURE CAUGHT: the scope globs wrong in either direction. Too wide:
  // shadcn, the marketing site or a test fixture fails lint. Too narrow: the
  // rule silently stops covering app components.
  it.each([
    ["src/components/ui/__fixture.tsx", 0],
    ["src/marketing/__fixture.tsx", 0],
    ["src/routes/__fixture.test.tsx", 0],
    ["src/components/__fixture.stories.tsx", 0],
    ["src/lib/__fixture.ts", 0],
    ["src/components/provider/__fixture.tsx", 1],
  ])("lints %s with %i design errors", async (path, count) => {
    // A plain string, not JSX: the .ts path must still parse.
    expect(await designErrors(`export const a = "p-2 bg-amber-50";\n`, path)).toHaveLength(count);
  });
});

describe("SVC-549: elevation rule", () => {
  // FAILURE CAUGHT: an off-scale shadow comes back. Two levels only: surface
  // (flat, or shadow-sm on a tappable card) and raised (shadow-lg pill/FAB/
  // floating control, shadow-xl sheet/dialog). Each row is a hole a narrower
  // pattern would leave: the variant prefix (ServiceCard's hover lift), the
  // bare default shadow, sizes outside the set, arbitrary values, and a
  // shadow colour that makes a third look.
  it.each([
    ["mid shadow", "shadow-md"],
    ["hover variant", "hover:shadow-md"],
    ["bare default shadow", "shadow"],
    ["2xl shadow", "shadow-2xl"],
    ["xs shadow", "shadow-xs"],
    ["inner shadow", "shadow-inner"],
    ["arbitrary shadow", "shadow-[0_2px_4px_rgba(0,0,0,0.1)]"],
    ["shadow colour", "shadow-primary/20"],
    ["important prefix", "!shadow-md"],
  ])("fails a %s (%s)", async (_, cls) => {
    expect(await designErrors(jsx(`p-2 ${cls}`))).toHaveLength(1);
  });

  // FAILURE CAUGHT: an over-broad pattern. The allowed levels and shadow-none
  // must pass, or every sheet goes red; drop-shadow (text and pins over
  // images and maps), transition-shadow (ServiceRequestRow animates its ring)
  // and CSS box-shadow in Leaflet marker HTML are not elevation classes.
  it("passes the two levels, shadow-none and the non-elevation shadows", async () => {
    const allowed = [
      "shadow-sm shadow-lg shadow-xl shadow-none hover:shadow-lg",
      "drop-shadow-lg drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] transition-shadow",
    ].join(" ");
    expect(await designErrors(jsx(allowed))).toEqual([]);
    const marker =
      "export const html = (c: string) => `<div style='box-shadow: 0 1px 2px ${c}'></div>`;\n";
    expect(await designErrors(marker)).toEqual([]);
  });

  // KNOWN LIMIT (accepted, SVC-549): the rule matches any string token
  // "shadow", so a user-visible sentence with the plain word is flagged too.
  // No tsx string has one today. If one is ever needed, put it through t()
  // (locale JSON isn't linted) rather than loosening the pattern.
  it("flags the plain word shadow in a sentence (known limit)", async () => {
    const code = `export const a = "Park in the shadow of the gate";\n`;
    expect(await designErrors(code)).toHaveLength(1);
  });
});

describe("SVC-527: design-rule exceptions in src/", () => {
  const ALLOWED = /-- design-rule: (badge|decorative tint)\s*(\*\/\s*\}?)?\s*$/;
  // A disable that names no-restricted-syntax. The audit is scoped to this
  // rule: other eslint-disable lines (no-explicit-any …) are out of scope.
  const DISABLE = /eslint-disable(-next-line|-line)?\b.*\bno-restricted-syntax\b/;

  function sources(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) return sources(path);
      return /\.(ts|tsx)$/.test(name) && !/\.(test|stories)\./.test(name) ? [path] : [];
    });
  }

  // FAILURE CAUGHT: a third exception reason ("hero", "legacy") or a reason-
  // less disable of the design rule. The ticket allows exactly two, so each
  // new one is a design decision that has to go through the epic, not a lint
  // comment in a PR.
  it("allows only the badge and decorative-tint reasons", () => {
    const bad = sources(join(ROOT, "src")).flatMap((path) =>
      readFileSync(path, "utf8")
        .split(/\r?\n/)
        .flatMap((line, i) =>
          DISABLE.test(line) && !ALLOWED.test(line)
            ? [`${relative(ROOT, path).split(sep).join("/")}:${i + 1}: ${line.trim()}`]
            : [],
        ),
    );
    expect(bad).toEqual([]);
  });

  // FAILURE CAUGHT: the audit's patterns going blind, which would make the
  // test above pass however many reasons pile up.
  it("tells an allowed reason from a made-up one", () => {
    const ok = "// eslint-disable-next-line no-restricted-syntax -- design-rule: badge";
    const tint =
      "{/* eslint-disable-next-line no-restricted-syntax -- design-rule: decorative tint */}";
    const made = "// eslint-disable-next-line no-restricted-syntax -- design-rule: hero";
    const bare = "/* eslint-disable no-restricted-syntax */";
    for (const l of [ok, tint, made, bare]) expect(DISABLE.test(l), l).toBe(true);
    expect(ALLOWED.test(ok)).toBe(true);
    expect(ALLOWED.test(tint)).toBe(true);
    expect(ALLOWED.test(made)).toBe(false);
    expect(ALLOWED.test(bare)).toBe(false);
  });
});
