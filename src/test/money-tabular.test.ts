/**
 * Every rupee amount on screen uses tabular figures (SVC-525).
 *
 * With proportional digits, "₹1,111" is narrower than "₹8,888". A column of
 * amounts then stops lining up, and a live total shifts sideways as it changes.
 * `formatRupees` / `formatPaise` return plain strings, so the class has to sit
 * on the element that paints them.
 *
 * The test parses every app .tsx file with the TypeScript compiler. For each
 * call rendered as JSX content (not as an attribute such as aria-label), it
 * finds the nearest enclosing JSX element. That element, or its parent, must
 * carry `tabular-nums` in its className. The search stops one level up on
 * purpose: a page root with `tabular-nums` would otherwise pass every amount on
 * the page, including the ones whose own row overrides the font.
 *
 * Screen-reader-only text (`sr-only`) is exempt because nothing is painted.
 * An amount formatted into a variable first and rendered later is not seen by
 * this test.
 *
 * FAILURE CAUGHT: a new card, row or total that renders `{formatRupees(x)}`
 * without `tabular-nums`, so its digits wobble.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { globSync } from "tinyglobby";
import ts from "typescript";

const SRC = join(process.cwd(), "src");

const files = globSync(["**/*.tsx"], {
  cwd: SRC,
  ignore: ["components/ui/**", "marketing/**", "**/*.test.tsx"],
});

const MONEY = new Set(["formatRupees", "formatPaise"]);

type JsxEl = ts.JsxElement | ts.JsxSelfClosingElement;

function classNameText(el: JsxEl, sf: ts.SourceFile): string {
  const attrs = ts.isJsxElement(el) ? el.openingElement.attributes : el.attributes;
  const cls = attrs.properties.find(
    (p): p is ts.JsxAttribute => ts.isJsxAttribute(p) && p.name.getText(sf) === "className",
  );
  return cls?.initializer?.getText(sf) ?? "";
}

/** The enclosing JSX element of a node, skipping fragments. */
function enclosingElement(node: ts.Node): JsxEl | undefined {
  for (let n = node.parent; n; n = n.parent) {
    if (ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n)) return n;
  }
  return undefined;
}

/**
 * The element whose text content this call becomes, or undefined when it is
 * not painted (an attribute, or plain code outside JSX).
 */
function paintedIn(call: ts.CallExpression): JsxEl | undefined {
  for (let n: ts.Node = call.parent; n; n = n.parent) {
    if (ts.isJsxAttribute(n)) return undefined;
    if (ts.isJsxExpression(n)) {
      if (ts.isJsxAttribute(n.parent)) return undefined;
      return enclosingElement(n);
    }
    if (ts.isSourceFile(n)) return undefined;
  }
  return undefined;
}

/** `file:line` of every painted amount without tabular-nums close by. */
function bareAmounts(file: string, source: string): string[] {
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const out: string[] = [];

  const visit = (node: ts.Node) => {
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      MONEY.has(node.expression.text)
    ) {
      const el = paintedIn(node);
      if (el) {
        const own = classNameText(el, sf);
        const parent = enclosingElement(el);
        const up = parent ? classNameText(parent, sf) : "";
        if (
          !own.includes("sr-only") &&
          !own.includes("tabular-nums") &&
          !up.includes("tabular-nums")
        ) {
          const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
          out.push(`${file}:${line + 1}`);
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}

describe("money uses tabular-nums", () => {
  it("scans the app's screens", () => {
    expect(files.length).toBeGreaterThan(100);
  });

  it("puts tabular-nums on, or right around, every painted amount", () => {
    const bare = files.flatMap((f) => bareAmounts(f, readFileSync(join(SRC, f), "utf8")));
    expect(bare).toEqual([]);
  });
});

describe("the checker itself", () => {
  const check = (jsx: string) =>
    bareAmounts("x.tsx", `export const X = () => (${jsx});`).length === 0;

  it("accepts the class on the element that paints the amount", () => {
    expect(check(`<p className="tabular-nums">{formatRupees(1)}</p>`)).toBe(true);
  });

  it("accepts the class one level up", () => {
    expect(check(`<div className="tabular-nums"><span>{formatRupees(1)}</span></div>`)).toBe(true);
  });

  it("rejects a page root two levels up, which would pass every amount on the page", () => {
    expect(
      check(`<main className="tabular-nums"><div><span>{formatRupees(1)}</span></div></main>`),
    ).toBe(false);
  });

  it("sees an amount inside a translated string", () => {
    expect(check(`<p>{t("total", { amount: formatPaise(100) })}</p>`)).toBe(false);
  });

  it("ignores attributes, which paint no digits", () => {
    expect(check(`<button aria-label={formatRupees(1)}>Pay</button>`)).toBe(true);
  });
});
