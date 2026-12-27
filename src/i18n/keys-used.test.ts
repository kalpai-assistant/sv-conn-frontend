/**
 * Every key the translated screens ask for exists (SVC-375).
 *
 * i18next renders a missing key as the key itself — `jobs.emtpyTitle` on a
 * Pro's screen — and a typo there passes typecheck, lint and the parity test
 * (which compares the JSON files with each other, not with the code). This
 * reads the source of each translated file and checks each literal key
 * against the English resources; parity then carries it to hi and mr.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { globSync } from "tinyglobby";
import { resources } from "./index";

const SRC = join(process.cwd(), "src");

const files = globSync(
  [
    "routes/pro/**/*.tsx",
    "components/pro/**/*.tsx",
    "components/language/**/*.tsx",
    // SVC-376: the SP's own screens. A file not yet moved has no t("…") and
    // passes trivially.
    "routes/provider/**/*.tsx",
    "components/provider/**/*.tsx",
    "hooks/useTeam.ts",
    "hooks/useBookingOffer.ts",
    "hooks/useProEarnings.ts",
    "hooks/usePayoutMethodForm.ts",
    "lib/earnings-ranges.ts",
    "lib/payout-status.ts",
    "lib/payout-validation.ts",
    "components/MapPicker.tsx",
    "components/PlacesSearchBar.tsx",
    "lib/job-status.ts",
    "lib/pro-kyc.ts",
    "lib/pro-location.ts",
    "lib/pro-decline.ts",
    "components/BottomNav.tsx",
    "components/LogoutButton.tsx",
    "hooks/useSignOut.ts",
    "components/DeleteAccountButton.tsx",
    "components/NotificationsRow.tsx",
    "components/LocationGate.tsx",
    "components/LocationGateHost.tsx",
    // SVC-395: the Pro's foreground push toasts and the app-update nudge.
    "lib/notifications.ts",
    "components/AppVersionGate.tsx",
    // SVC-508 item 10: the SP/Pro online card and its hook.
    "components/WorkStatusCard.tsx",
    "hooks/useWorkStatus.ts",
    // SVC-522: the status pill on customer, SP and Pro lists.
    "components/StatusPill.tsx",
    // SVC-530: the customer's bookings list (toasts, empty state, slot words).
    "routes/bookings.tsx",
    // SVC-535: the customer profile's group labels, rows, captions and values.
    "routes/profile.tsx",
    // SVC-554: the cart's payment choice, footer and cancellation notice.
    "routes/cart.tsx",
    // SVC-532: the floating cart pill.
    "components/cart/CartFab.tsx",
    // SVC-537: the login screen's promise, terms line, links and field label
    // (its headings and the OTP step are still literals).
    "components/AuthFlow.tsx",
    // SVC-533: the service sheet's section chips.
    "components/service/SectionChips.tsx",
  ],
  { cwd: SRC, ignore: ["**/*.test.{ts,tsx}"] },
);

function has(tree: unknown, path: string): boolean {
  let node = tree;
  for (const part of path.split(".")) {
    if (node === null || typeof node !== "object" || !(part in node)) return false;
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === "string";
}

describe("translation keys used by the translated screens", () => {
  it("covers the files it should", () => {
    expect(files.length).toBeGreaterThanOrEqual(10);
  });

  for (const file of files) {
    it(`${file} asks only for keys that exist`, () => {
      const source = readFileSync(join(SRC, file), "utf8");
      // t("…"), tc("…"), getFixedT(…)("…"). Template keys (jobStatus.${…}) are
      // checked by job-status.test instead.
      const keys = [...source.matchAll(/\bt[c]?\(\s*"([A-Za-z0-9_.]+)"/g)].map((m) => m[1]);
      // A plural key is stored as key_one / key_other and asked for bare.
      const exists = (key: string) =>
        [key, `${key}_other`].some(
          (k) =>
            has(resources.en.common, k) ||
            has(resources.en.pro, k) ||
            has(resources.en.provider, k),
        );
      const missing = keys.filter((key) => !exists(key));
      expect(missing).toEqual([]);
    });
  }
});
