/**
 * SVC-544 (V12): the `.catalog-art` rules the bundled category art relies on.
 *
 * FAILURE CAUGHT: the class renamed or deleted on one side only. The TSX would
 * still add `catalog-art` and every test of the components would pass, while
 * the white-backed art glares on the dark page again. jsdom applies no CSS,
 * so the stylesheet itself is what's checked.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(resolve(__dirname, "../styles.css"), "utf8");

const rule = (selector: string) => {
  const at = css.indexOf(`${selector} {`);
  expect(at, `${selector} rule in styles.css`).toBeGreaterThan(-1);
  return css.slice(at, css.indexOf("}", at));
};

describe("catalog-art in styles.css", () => {
  it("multiplies the art onto bg-accent in light mode", () => {
    expect(rule(".catalog-art")).toMatch(/mix-blend-mode:\s*multiply/);
  });

  it("dims the art and drops the blend in dark mode", () => {
    const dark = rule(".dark .catalog-art");
    expect(dark).toMatch(/filter:\s*brightness\(0\.85\)/);
    expect(dark).toMatch(/mix-blend-mode:\s*normal/);
  });
});
