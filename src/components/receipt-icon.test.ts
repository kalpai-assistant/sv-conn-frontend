/**
 * SVC-536 V6: the receipt icon in a ₹ app.
 *
 * FAILURE CAUGHT: lucide's plain `Receipt` draws a "$" on the slip. It came
 * back in the cart bill chip, the SP earnings empty state and the About
 * "Refund Policy" row; any of the three regressing to it shows a dollar sign
 * to an Indian customer or pro. A render test would need each screen's hooks
 * mocked to reach the icon, so this reads the imports instead.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const FILES = [
  "src/components/cart/PricingBreakdown.tsx",
  "src/components/provider/EarningsWindow.tsx",
  "src/routes/about.tsx",
];

const lucideImport = (source: string) =>
  source.match(/import\s*\{([^}]*)\}\s*from\s*"lucide-react"/)?.[1] ?? "";

describe.each(FILES)("%s", (file) => {
  const source = readFileSync(resolve(process.cwd(), file), "utf8");
  const names = lucideImport(source)
    .split(",")
    .map((n) => n.trim())
    .filter(Boolean);

  it("uses the rupee receipt, never the dollar one", () => {
    expect(names).toContain("ReceiptIndianRupee");
    expect(names).not.toContain("Receipt");
    // Any bare use (JSX, an icon: field). \b after "Receipt" doesn't match
    // inside "ReceiptIndianRupee" ("t" then "I" is no word boundary).
    expect(source).not.toMatch(/\bReceipt\b/);
  });
});
