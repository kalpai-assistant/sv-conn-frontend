/**
 * The service request queue in a real browser, with the API mocked (SVC-440). The
 * shape of each mock is the "Service requests (SVC-440)" section of the backend's
 * ADMIN.md. Each flow runs in both colour schemes, because night mode only swaps
 * tokens and fixed colours can clash.
 *
 * Browsing writes nothing, so every write here is refused. The two rejects
 * (SVC-442) have their own spec, service-request-actions.spec.ts, and Approve
 * (SVC-441) has service-request-approve.spec.ts. The one write allowed here is
 * Clear ban (SVC-508), only for an SP the mock has banned.
 */
import { expect, test, type Page } from "@playwright/test";

const TOKEN_KEY = "eazyserv-admin:session_token";

type Role = "admin" | "ops" | "support";

const WINDOW = {
  id: "sr-window",
  status: "PENDING",
  proposed_name: "Window cleaning",
  category_id: "c-cleaning",
  category_name: "Cleaning",
  sp_user_id: "u-rakesh",
  sp_display_name: "Rakesh Services",
  created_at: "2026-11-26T09:30:00Z",
  created_service_category_name: null as string | null,
};

const SOFA = {
  ...WINDOW,
  id: "sr-sofa",
  proposed_name: "Sofa steam wash",
  sp_user_id: "u-meera",
  sp_display_name: "Meera Home Care",
  created_at: "2026-11-25T09:30:00Z",
};

const REJECTED = {
  ...WINDOW,
  id: "sr-rejected",
  status: "REJECTED_WITH_REASON",
  proposed_name: "Gutter check",
};

// The longest pill, beside a long SP name: the row must still show the name in full.
const RECOMMENDED = {
  ...WINDOW,
  id: "sr-recommended",
  status: "REJECTED_WITH_RECOMMENDATION",
  proposed_name: "Kitchen chimney wash",
  sp_display_name: "Sparkle Home Services Private Limited",
  category_name: "Appliance cleaning and servicing",
};

// SVC-508: approved into a different category than the SP proposed.
const APPROVED = {
  ...WINDOW,
  id: "sr-approved",
  status: "APPROVED",
  proposed_name: "Balcony grill paint",
  category_name: "Cleaning",
  created_service_category_name: "Painting",
};

const ALL_ROWS = [WINDOW, SOFA, REJECTED, RECOMMENDED, APPROVED];

type Row = typeof WINDOW;

const BAN = {
  banned_until: "2026-12-30T09:30:00Z",
  reason: "Spam detection: 10 rejections",
};

function detail(row: Row, bannedSp: string | null) {
  const resolved = row.status !== "PENDING";
  const approved = row.status === "APPROVED";
  return {
    id: row.id,
    status: row.status,
    proposed_name: row.proposed_name,
    proposed_description: "Clean indoor and outdoor windows, up to the 2nd floor.",
    proposed_price: 299,
    proposed_price_unit: "PER_VISIT",
    category_id: row.category_id,
    category_name: row.category_name,
    created_at: row.created_at,
    sp: {
      user_id: row.sp_user_id,
      display_name: row.sp_display_name,
      business_name: row.sp_display_name,
      name: "Rakesh",
      phone: "+919800000001",
      kyc_status: "verified",
      is_active: true,
      active_ban: row.sp_user_id === bannedSp ? BAN : null,
    },
    rejection_reason: resolved && !approved ? "Too close to an existing service." : null,
    recommended_service_id: null,
    recommended_service_name: null,
    created_service_id: approved ? "s-created" : null,
    created_service_name: approved ? row.proposed_name : null,
    created_service_category_id: approved ? "c-painting" : null,
    created_service_category_name: row.created_service_category_name,
    resolved_at: resolved ? "2026-11-27T09:30:00Z" : null,
    similar_services: resolved
      ? []
      : [
          {
            service_id: "s-glass",
            service_name: "Window & glass cleaning",
            category_name: "Cleaning",
            score: 0.7812,
            base_price: 499,
            price_unit: "PER_VISIT",
          },
          {
            service_id: "s-deep",
            service_name: "Deep cleaning",
            category_name: "Cleaning",
            score: 0.42,
            base_price: 1499.5,
            price_unit: "PER_SQFT",
          },
        ],
    similar_pending: resolved
      ? []
      : [
          {
            request_id: "sr-washing",
            proposed_name: "Window washing",
            category_name: "Cleaning",
            score: 0.81,
            sp_display_name: "Spark Services",
          },
          {
            request_id: "sr-panes",
            proposed_name: "Pane polish",
            category_name: "Cleaning",
            score: 0.75,
            sp_display_name: "Clear View Co",
          },
        ],
  };
}

async function mockBackend(
  page: Page,
  role: Role = "admin",
  { bannedSp = null }: { bannedSp?: string | null } = {},
) {
  const lists: URLSearchParams[] = [];
  const writes: string[] = [];
  let banned = bannedSp;
  await page.addInitScript(
    ([key, token]) => window.sessionStorage.setItem(key, token),
    [TOKEN_KEY, "session-1"],
  );
  await page.route("**/api/v1/admin/**", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/api\/v1\/admin/, "");
    if (request.method() !== "GET") {
      writes.push(`${request.method()} ${path}`);
      const clear = path.match(/^\/service-requests\/sps\/([\w-]+)\/clear-ban$/);
      if (request.method() === "POST" && clear && clear[1] === banned) {
        banned = null;
        return route.fulfill({
          json: {
            sp_user_id: clear[1],
            ban_id: "ban-1",
            ...BAN,
            cleared_at: "2026-12-03T09:30:00Z",
            cleared_by: "a1",
          },
        });
      }
      return route.fulfill({ status: 405, json: { message: "No writes here" } });
    }
    if (path === "/auth/me") {
      return route.fulfill({
        json: { id: "a1", email: `${role}@eazyserv.local`, role, last_login_at: null },
      });
    }
    if (path === "/providers/kyc/pending/count") {
      return route.fulfill({ json: { count: 4 } });
    }
    if (path === "/service-requests/count") {
      return route.fulfill({ json: { count: 2 } });
    }
    if (path === "/service-requests") {
      lists.push(url.searchParams);
      const status = url.searchParams.get("status");
      const rows =
        status === "rejected"
          ? [REJECTED, RECOMMENDED]
          : status === "approved"
            ? [APPROVED]
            : status === "all"
              ? ALL_ROWS
              : [WINDOW, SOFA];
      return route.fulfill({ json: rows });
    }
    const one = path.match(/^\/service-requests\/([\w-]+)$/);
    const row = ALL_ROWS.find((item) => item.id === one?.[1]);
    if (row) {
      return route.fulfill({ json: detail(row, banned) });
    }
    return route.fulfill({ status: 404, json: { message: `Unmocked ${path}` } });
  });
  return { lists, writes };
}

const pane = (page: Page) => page.getByRole("region", { name: "Service request detail" });
const queue = (page: Page) => page.getByRole("region", { name: "Service request queue" });
const ACTIONS = ["Approve", "Reject with reason", "Reject with recommendation"];

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`in ${colorScheme} mode`, () => {
    test.use({ colorScheme, viewport: { width: 1280, height: 800 } });

    test("the sidebar shows both pending badges", async ({ page }) => {
      await mockBackend(page);
      await page.goto("/operator/service-requests");

      const nav = page.getByRole("navigation", { name: "Admin sections" });
      await expect(nav.getByRole("link", { name: "Service requests, 2 pending" })).toBeVisible();
      await expect(nav.getByRole("link", { name: "KYC, 4 pending" })).toBeVisible();
    });

    test("an admin opens a pending request and sees both similar sections", async ({ page }) => {
      const backend = await mockBackend(page);
      await page.goto("/operator/service-requests");

      await queue(page)
        .getByRole("button", { name: /Window cleaning/ })
        .click();

      await expect(pane(page).getByRole("heading", { name: "Window cleaning" })).toBeVisible();
      await expect(pane(page).getByText("Rakesh Services")).toBeVisible();
      await expect(pane(page).getByText("₹299 per visit")).toBeVisible();

      const services = pane(page).getByRole("region", { name: "Similar existing services" });
      const serviceRows = services.getByRole("listitem");
      await expect(serviceRows).toHaveCount(2);
      await expect(serviceRows.nth(0)).toHaveText(
        "Window & glass cleaning · Cleaning · ₹499 per visit78% match",
      );
      await expect(serviceRows.nth(1)).toHaveText(
        "Deep cleaning · Cleaning · ₹1,499.50 per sq ft42% match",
      );
      // A similar service is never flagged: the ⚠ is for pending overlaps.
      await expect(services.getByRole("img", { name: "Likely duplicate" })).toHaveCount(0);

      const pending = pane(page).getByRole("region", { name: "Similar pending requests" });
      const pendingRows = pending.getByRole("listitem");
      await expect(pendingRows).toHaveCount(2);
      await expect(pendingRows.nth(0)).toHaveText("Window washing · from Spark Services81% match");
      await expect(pendingRows.nth(0).getByRole("img", { name: "Likely duplicate" })).toBeVisible();
      // Exactly 75% is not above the line.
      await expect(pendingRows.nth(1)).toHaveText("Pane polish · from Clear View Co75% match");
      await expect(pendingRows.nth(1).getByRole("img", { name: "Likely duplicate" })).toHaveCount(
        0,
      );
      await expect(
        pending.getByText("Consider waiting for one to be resolved, or batch-handle together."),
      ).toBeVisible();

      expect(backend.writes).toEqual([]);
    });

    for (const role of ["admin", "ops"] as const) {
      // SVC-441 changed this on purpose: Approve is live too, and its "Not
      // available yet" title and note are gone.
      test(`${role} sees all three actions live`, async ({ page }) => {
        const backend = await mockBackend(page, role);
        await page.goto("/operator/service-requests");
        await queue(page)
          .getByRole("button", { name: /Window cleaning/ })
          .click();

        for (const name of ACTIONS) {
          const button = pane(page).getByRole("button", { name });
          await expect(button).toBeEnabled();
          await expect(button).not.toHaveAttribute("title", /.*/);
        }
        await expect(pane(page).getByText(/Not available yet/)).toHaveCount(0);
        await expect(pane(page).getByText(/Read-only/)).toHaveCount(0);
        expect(backend.writes).toEqual([]);
      });
    }

    test("support reads the request and gets no actions", async ({ page }) => {
      await mockBackend(page, "support");
      await page.goto("/operator/service-requests");
      await queue(page)
        .getByRole("button", { name: /Window cleaning/ })
        .click();

      await expect(
        pane(page).getByRole("region", { name: "Similar pending requests" }),
      ).toBeVisible();
      await expect(
        pane(page).getByText("Read-only: your role can't approve or reject."),
      ).toBeVisible();
      for (const name of ACTIONS) {
        await expect(page.getByRole("button", { name })).toHaveCount(0);
      }
    });

    test("the filter and sort change the list", async ({ page }) => {
      const backend = await mockBackend(page);
      await page.goto("/operator/service-requests");
      await expect(queue(page).getByRole("button", { name: /Sofa steam wash/ })).toBeVisible();

      await page
        .getByRole("navigation", { name: "Service request filters" })
        .getByRole("link", { name: "Rejected" })
        .click();
      await expect(page).toHaveURL(/tab=rejected/);
      await expect(queue(page).getByRole("button", { name: /Gutter check/ })).toBeVisible();
      await expect(queue(page).getByRole("button", { name: /Sofa steam wash/ })).toHaveCount(0);

      const sortBy = page.getByRole("combobox", { name: "Sort by" });
      await expect(sortBy).toHaveText("Newest");
      await sortBy.click();
      await page.getByRole("option", { name: "Category" }).click();
      await expect(page).toHaveURL(/sort=category/);
      await expect(page).toHaveURL(/tab=rejected/);
      await expect(sortBy).toHaveText("Category");
      await expect.poll(() => backend.lists.at(-1)?.get("sort")).toBe("category");

      const asked = backend.lists.map((params) => `${params.get("status")}/${params.get("sort")}`);
      expect(asked).toContain("pending/newest");
      expect(asked).toContain("rejected/newest");
      expect(asked.at(-1)).toBe("rejected/category");
    });

    test("a long status pill leaves the SP name and category in full", async ({ page }) => {
      await page.setViewportSize({ width: 1366, height: 800 });
      await mockBackend(page);
      await page.goto("/operator/service-requests?tab=rejected");

      const row = queue(page).getByRole("button", { name: /Kitchen chimney wash/ });
      await expect(row.getByText("Rejected, existing service recommended")).toBeVisible();
      // SVC-508: the category line reads "Proposed: <category>".
      for (const text of [RECOMMENDED.sp_display_name, `Proposed: ${RECOMMENDED.category_name}`]) {
        const line = row.getByText(text, { exact: true });
        await expect(line).toBeVisible();
        // Nothing clipped: an ellipsis or overflow would make it wider than its box.
        expect(await line.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      }
    });

    test("a resolved request shows its resolution, not the comparison", async ({ page }) => {
      await mockBackend(page);
      await page.goto("/operator/service-requests?tab=rejected");
      await queue(page)
        .getByRole("button", { name: /Gutter check/ })
        .click();

      await expect(pane(page).getByText("Too close to an existing service.")).toBeVisible();
      await expect(
        pane(page).getByRole("region", { name: "Similar existing services" }),
      ).toHaveCount(0);
      for (const name of ACTIONS) {
        await expect(page.getByRole("button", { name })).toHaveCount(0);
      }
    });

    // SVC-508: the ban was invisible in the admin, so an SP banned by the spam
    // check had no way back short of a DB edit.
    test("an admin sees a banned SP's ban and clears it", async ({ page }) => {
      const backend = await mockBackend(page, "admin", { bannedSp: SOFA.sp_user_id });
      await page.goto("/operator/service-requests");
      await queue(page)
        .getByRole("button", { name: /Sofa steam wash/ })
        .click();

      const line = pane(page).getByText(/^Banned from service requests until/);
      await expect(line).toBeVisible();
      await expect(pane(page).getByText(BAN.reason)).toBeVisible();

      await pane(page).getByRole("button", { name: "Clear ban" }).click();
      const dialog = page.getByRole("dialog", { name: `Clear ${SOFA.sp_display_name}'s ban?` });
      await expect(dialog).toBeVisible();
      // Nothing is written until the confirm.
      expect(backend.writes).toEqual([]);
      await dialog.getByRole("button", { name: "Clear ban" }).click();

      await expect(dialog).toHaveCount(0);
      await expect(line).toHaveCount(0);
      expect(backend.writes).toEqual([`POST /service-requests/sps/${SOFA.sp_user_id}/clear-ban`]);
    });

    test("support sees the ban but no Clear ban", async ({ page }) => {
      const backend = await mockBackend(page, "support", { bannedSp: SOFA.sp_user_id });
      await page.goto("/operator/service-requests");
      await queue(page)
        .getByRole("button", { name: /Sofa steam wash/ })
        .click();

      await expect(pane(page).getByText(/^Banned from service requests until/)).toBeVisible();
      await expect(page.getByRole("button", { name: "Clear ban" })).toHaveCount(0);
      expect(backend.writes).toEqual([]);
    });

    test("an SP with no ban shows no ban line", async ({ page }) => {
      await mockBackend(page);
      await page.goto("/operator/service-requests");
      await queue(page)
        .getByRole("button", { name: /Window cleaning/ })
        .click();

      await expect(pane(page).getByRole("heading", { name: "Window cleaning" })).toBeVisible();
      await expect(pane(page).getByText(/Banned from service requests/)).toHaveCount(0);
    });

    // SVC-508: an approved request moved to another category read as if it
    // were still in the SP's proposed one.
    test("an approved request shows the proposed and the final category", async ({ page }) => {
      await mockBackend(page);
      await page.goto("/operator/service-requests?tab=approved");

      const row = queue(page).getByRole("button", { name: /Balcony grill paint/ });
      await expect(row.getByText("Proposed: Cleaning → Painting")).toBeVisible();
      await row.click();

      const terms = pane(page).locator("dt");
      await expect(terms.filter({ hasText: /^Proposed category$/ })).toBeVisible();
      await expect(terms.filter({ hasText: /^Final category$/ })).toBeVisible();
      await expect(
        terms.filter({ hasText: /^Final category$/ }).locator("xpath=following-sibling::dd[1]"),
      ).toHaveText("Painting");
    });

    test("a pending request shows its proposed category and no final one", async ({ page }) => {
      await mockBackend(page);
      await page.goto("/operator/service-requests");
      const row = queue(page).getByRole("button", { name: /Window cleaning/ });
      await expect(row.getByText("Proposed: Cleaning", { exact: true })).toBeVisible();
      await row.click();
      await expect(
        pane(page)
          .locator("dt")
          .filter({ hasText: /^Proposed category$/ }),
      ).toBeVisible();
      await expect(pane(page).getByText("Final category")).toHaveCount(0);
    });
  });
}
