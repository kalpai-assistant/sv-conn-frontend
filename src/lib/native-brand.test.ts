/**
 * SVC-527: the brand blue as an sRGB hex, for the two places theme tokens
 * can't reach (the native StatusBar and the no-React boot fallback), plus the
 * copies outside src/ that the lint doesn't see. None of them can read
 * `--primary`, so this test is what keeps them on it.
 */
import { describe, expect, it } from "vitest";
import { appThemes, paint, readRepoFile } from "@/test/contrast";
import { NATIVE_BRAND_PRIMARY } from "./native-brand";

/** Linear-light sRGB → `#RRGGBB`, gamma-encoded as the browser paints it. */
function hex(linear: [number, number, number]): string {
  const encode = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
  return (
    "#" +
    linear
      .map((c) =>
        Math.round(encode(c) * 255)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
      .toUpperCase()
  );
}

/** Every capture of `pattern` in a repo file, upper-cased. */
const copies = (path: string, pattern: RegExp) =>
  [...readRepoFile(path).matchAll(pattern)].map((m) => m[1].toUpperCase());

describe("SVC-527: native brand hex", () => {
  // FAILURE CAUGHT: `--primary` changes in styles.css while the StatusBar and
  // the boot fallback keep painting the old blue: the native chrome and the
  // app no longer match, and nothing else would notice.
  it("is the light --primary token in sRGB", () => {
    const primary = appThemes().light.get("primary");
    expect(primary).toBeDefined();
    expect(NATIVE_BRAND_PRIMARY.toUpperCase()).toBe(hex(paint(primary!)));
  });

  // FAILURE CAUGHT: one of the copies outside src/ drifts from the constant
  // (splash background, PWA theme colour, offline page). Each is matched at
  // its own anchor, so an extra decorative hex in the same file is ignored and
  // a moved anchor fails loudly on the length check.
  it.each([
    ["capacitor.config.ts", /backgroundColor:\s*"(#[0-9a-fA-F]{6})"/g, 2],
    ["index.mobile.html", /name="theme-color"\s+content="(#[0-9a-fA-F]{6})"/g, 1],
    ["index.mobile.html", /linear-gradient\(180deg,\s*(#[0-9a-fA-F]{6})/g, 1],
    ["vite.config.ts", /theme_color:\s*"(#[0-9a-fA-F]{6})"/g, 1],
    ["public/offline.html", /--brand:\s*(#[0-9a-fA-F]{6})/g, 1],
  ] as const)("%s holds the same hex (%s)", (path, pattern, count) => {
    const found = copies(path, pattern);
    expect(found).toHaveLength(count);
    for (const c of found) expect(c).toBe(NATIVE_BRAND_PRIMARY.toUpperCase());
  });
});
