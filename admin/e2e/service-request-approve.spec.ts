/**
 * Approving a service request in a real browser, with the API mocked (SVC-441).
 * The mock follows the "Approving (SVC-441)" section of the backend's ADMIN.md:
 * the POST returns the updated detail, and the list, the detail and the pending
 * count all read one in-memory store, so a refresh shows what changed. The
 * catalog tree feeds the category select. Each flow runs in both colour schemes,
 * because night mode only swaps tokens.
 */
import { expect, test, type Page } from "@playwright/test";

const TOKEN_KEY = "eazyserv-admin:session_token";

type Status = "PENDING" | "APPROVED" | "REJECTED_WITH_REASON";

interface StoredRequest {
  id: string;
  status: Status;
  proposed_name: string;
  proposed_price_unit: string;
  category_id: string;
  category_name: string;
  sp_display_name: string;
  kyc_status: string;
  sp_active: boolean;
  created_at: string;
  created_service_id: string | null;
  created_service_name: string | null;
  rejection_reason: string | null;
  resolved_at: string | null;
}

function category(
  id: string,
  name: string,
  { active = true, children = [] as object[] } = {},
): object {
  return {
    id,
    name,
    slug: id,
    description: null,
    icon_key: null,
    sort_order: 0,
    is_active: active,
    parent_id: null,
    children,
    services: [],
  };
}

// Cleaning holds services. Repairs holds Plumbing and an inactive Masonry. Old is
// inactive. Only Cleaning and Plumbing can take an approved service.
const TREE = {
  categories: [
    category("c-cleaning", "Cleaning"),
    category("c-repairs", "Repairs", {
      children: [
        category("c-plumbing", "Plumbing"),
        category("c-masonry", "Masonry", { active: false }),
      ],
    }),
    category("c-old", "Old services", { active: false }),
  ],
};

function fresh(): StoredRequest[] {
  const base = {
    status: "PENDING" as Status,
    proposed_price_unit: "PER_VISIT",
    category_id: "c-cleaning",
    category_name: "Cleaning",
    kyc_status: "verified",
    sp_active: true,
    created_service_id: null,
    created_service_name: null,
    rejection_reason: null,
    resolved_at: null,
  };
  return [
    {
      ...base,
      id: "sr-window",
      proposed_name: "Window cleaning",
      sp_display_name: "Rakesh Services",
      created_at: "2026-11-26T09:30:00Z",
    },
    {
      ...base,
      id: "sr-wall",
      proposed_name: "Wall crack filling",
      category_id: "c-masonry",
      category_name: "Masonry",
      sp_display_name: "Meera Home Care",
      kyc_status: "submitted",
      created_at: "2026-11-25T09:30:00Z",
    },
    {
      ...base,
      id: "sr-gutter",
      proposed_name: "Gutter clearing",
      sp_display_name: "Old Account Co",
      sp_active: false,
      created_at: "2026-11-24T09:30:00Z",
    },
  ];
}

function listRow(r: StoredRequest) {
  return {
    id: r.id,
    status: r.status,
    proposed_name: r.proposed_name,
    category_id: r.category_id,
    category_name: r.category_name,
    sp_user_id: `u-${r.id}`,
    sp_display_name: r.sp_display_name,
    created_at: r.created_at,
  };
}

function detail(r: StoredRequest) {
  return {
    ...listRow(r),
    proposed_description: "Clean indoor and outdoor windows, up to the 2nd floor.",
    proposed_price: 299,
    proposed_price_unit: r.proposed_price_unit,
    sp: {
      user_id: `u-${r.id}`,
      display_name: r.sp_display_name,
      business_name: r.sp_display_name,
      name: "Rakesh",
      phone: "+919800000001",
      kyc_status: r.kyc_status,
      is_active: r.sp_active,
    },
    rejection_reason: r.rejection_reason,
    recommended_service_id: null,
    recommended_service_name: null,
    created_service_id: r.created_service_id,
    created_service_name: r.created_service_name,
    resolved_at: r.resolved_at,
    similar_services: [],
    similar_pending: [],
  };
}

interface Refusal {
  status: number;
  json: { message: string; code: string; details?: Record<string, unknown> };
}

interface Options {
  /** Answer the next POST with a 409 NOT_PENDING, as if another admin resolved it first. */
  conflictOnPost?: boolean;
  /** Answer the next POST with this catalog refusal; later POSTs succeed. */
  refuseOnce?: Refusal;
}

async function mockBackend(page: Page, options: Options = {}) {
  const store = fresh();
  const posts: { path: string; body: unknown }[] = [];
  let refusal = options.refuseOnce;
  let countCalls = 0;
  await page.addInitScript(
    ([key, token]) => window.sessionStorage.setItem(key, token),
    [TOKEN_KEY, "session-1"],
  );
  await page.route("**/api/v1/admin/**", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/api\/v1\/admin/, "");
    if (path === "/auth/me") {
      return route.fulfill({
        json: { id: "a1", email: "admin@eazyserv.local", role: "admin", last_login_at: null },
      });
    }
    if (path === "/providers/kyc/pending/count") {
      return route.fulfill({ json: { count: 4 } });
    }
    if (path === "/service-requests/count") {
      countCalls += 1;
      return route.fulfill({ json: { count: store.filter((r) => r.status === "PENDING").length } });
    }
    if (path === "/catalog" && request.method() === "GET") {
      return route.fulfill({ json: TREE });
    }
    if (path === "/service-requests") {
      const status = url.searchParams.get("status");
      const rows = store.filter((r) =>
        status === "pending"
          ? r.status === "PENDING"
          : status === "approved"
            ? r.status === "APPROVED"
            : true,
      );
      return route.fulfill({ json: rows.map(listRow) });
    }
    const approve = path.match(/^\/service-requests\/([\w-]+)\/approve$/);
    if (approve && request.method() === "POST") {
      const body = request.postDataJSON();
      posts.push({ path, body });
      const row = store.find((r) => r.id === approve[1]);
      if (!row) {
        return route.fulfill({ status: 404, json: { code: "SERVICE_REQUEST_NOT_FOUND" } });
      }
      if (options.conflictOnPost) {
        row.status = "REJECTED_WITH_REASON";
        row.rejection_reason = "Resolved by someone else";
        row.resolved_at = "2026-11-29T09:00:00Z";
        return route.fulfill({
          status: 409,
          json: {
            message: "This service request is already resolved",
            code: "SERVICE_REQUEST_NOT_PENDING",
            details: { status: row.status },
          },
        });
      }
      if (refusal) {
        const answer = refusal;
        refusal = undefined;
        return route.fulfill({ status: answer.status, json: answer.json });
      }
      row.status = "APPROVED";
      row.created_service_id = `svc-${row.id}`;
      row.created_service_name = body.name;
      row.resolved_at = "2026-11-29T09:30:00Z";
      return route.fulfill({ json: detail(row) });
    }
    const one = path.match(/^\/service-requests\/([\w-]+)$/);
    const row = store.find((r) => r.id === one?.[1]);
    if (row && request.method() === "GET") {
      return route.fulfill({ json: detail(row) });
    }
    return route.fulfill({
      status: 404,
      json: { message: `Unmocked ${request.method()} ${path}` },
    });
  });
  return { posts, countCalls: () => countCalls };
}

const pane = (page: Page) => page.getByRole("region", { name: "Service request detail" });
const queue = (page: Page) => page.getByRole("region", { name: "Service request queue" });
const nav = (page: Page) => page.getByRole("navigation", { name: "Admin sections" });
const dialog = (page: Page) => page.getByRole("dialog");
const input = (page: Page, label: string) => dialog(page).getByLabel(label, { exact: true });
const submit = (page: Page) =>
  dialog(page).locator("form").getByRole("button", { name: "Approve", exact: true });

async function openApprove(page: Page, name: string) {
  await page.goto("/operator/service-requests");
  await expect(nav(page).getByRole("link", { name: "Service requests, 3 pending" })).toBeVisible();
  await queue(page)
    .getByRole("button", { name: new RegExp(name) })
    .click();
  await expect(pane(page).getByRole("heading", { name })).toBeVisible();
  await pane(page).getByRole("button", { name: "Approve" }).click();
  await expect(dialog(page).getByRole("heading", { name: `Approve: ${name}` })).toBeVisible();
  // The form shows once the categories have loaded.
  await expect(input(page, "Name")).toBeVisible();
}

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`in ${colorScheme} mode`, () => {
    test.use({ colorScheme, viewport: { width: 1280, height: 900 } });

    test("approve posts the edited form and shows the new service", async ({ page }) => {
      const backend = await mockBackend(page);
      await openApprove(page, "Window cleaning");

      // Prefilled from the proposal, an hour, 30%.
      await expect(input(page, "Name")).toHaveValue("Window cleaning");
      await expect(input(page, "Base price (₹)")).toHaveValue("299");
      await expect(input(page, "Duration (minutes)")).toHaveValue("60");
      await expect(input(page, "Platform commission (%)")).toHaveValue("30");
      await expect(dialog(page).getByText("SP suggested ₹299 per visit.")).toBeVisible();
      await expect(dialog(page).getByRole("combobox")).toHaveText("Cleaning");
      await expect(dialog(page).getByText("₹89.70 commission · ₹209.30 SP payout")).toBeVisible();

      await input(page, "Name").fill("Window cleaning (2 floors)");
      await input(page, "Platform commission (%)").fill("25");
      await expect(dialog(page).getByText("₹74.75 commission · ₹224.25 SP payout")).toBeVisible();
      await submit(page).click();

      await expect(dialog(page)).toHaveCount(0);
      expect(backend.posts).toEqual([
        {
          path: "/service-requests/sr-window/approve",
          body: {
            name: "Window cleaning (2 floors)",
            description: "Clean indoor and outdoor windows, up to the 2nd floor.",
            category_id: "c-cleaning",
            price_unit: "PER_VISIT",
            base_price: 299,
            duration_minutes: 60,
            min_qty: null,
            commission_pct: 25,
          },
        },
      ]);

      // The green resolution links to the new service; the actions are gone.
      await expect(pane(page).getByText("Added to the catalog as")).toBeVisible();
      const link = pane(page).getByRole("link", { name: "Window cleaning (2 floors)" });
      await expect(link).toHaveAttribute("href", "/operator/catalog/services/svc-sr-window");
      await expect(pane(page).getByRole("region", { name: "Actions" })).toHaveCount(0);

      // The queue and the badge refetched.
      await expect(
        nav(page).getByRole("link", { name: "Service requests, 2 pending" }),
      ).toBeVisible();
      await expect(queue(page).getByRole("button", { name: /Window cleaning/ })).toHaveCount(0);
      await page
        .getByRole("navigation", { name: "Service request filters" })
        .getByRole("link", { name: "Approved" })
        .click();
      await expect(queue(page).getByRole("button", { name: /Window cleaning/ })).toBeVisible();
    });

    test("the category select offers only categories an approved service can go in", async ({
      page,
    }) => {
      const backend = await mockBackend(page);
      // Proposed in Masonry, which is inactive: the select starts blank.
      await openApprove(page, "Wall crack filling");
      const select = dialog(page).getByRole("combobox");
      await expect(select).toHaveText("Pick a category");

      await submit(page).click();
      await expect(dialog(page).getByText("Pick a category.")).toBeVisible();
      expect(backend.posts).toEqual([]);

      await select.click();
      const options = page.getByRole("option");
      await expect(options).toHaveText(["Cleaning", "Plumbing"]);
      await page.getByRole("option", { name: "Plumbing" }).click();
      await submit(page).click();

      await expect(dialog(page)).toHaveCount(0);
      expect(backend.posts).toHaveLength(1);
      expect(backend.posts[0].body).toMatchObject({ category_id: "c-plumbing" });
    });

    test("an unverified SP and a deactivated SP are called out", async ({ page }) => {
      await mockBackend(page);
      await openApprove(page, "Wall crack filling");
      await expect(dialog(page).getByText("KYC pending")).toBeVisible();
      await expect(
        dialog(page).getByText(
          "Their KYC isn't verified yet. The service is added to them now; they get bookings for it once KYC is verified.",
        ),
      ).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(dialog(page)).toHaveCount(0);
      // The pane is aria-hidden while the dialog is open, so it's checked after.
      await expect(pane(page).getByText("KYC pending")).toBeVisible();

      await queue(page)
        .getByRole("button", { name: /Gutter clearing/ })
        .click();
      await expect(pane(page).getByText("Deactivated")).toBeVisible();
      await pane(page).getByRole("button", { name: "Approve" }).click();
      await expect(
        dialog(page).getByText(
          "This SP's account is deactivated or deleted, so nothing will be added to them. The service is still created.",
        ),
      ).toBeVisible();
      await page.keyboard.press("Escape");

      // A verified, active SP gets neither note.
      await queue(page)
        .getByRole("button", { name: /Window cleaning/ })
        .click();
      await expect(pane(page).getByText("KYC approved")).toBeVisible();
      await pane(page).getByRole("button", { name: "Approve" }).click();
      await expect(input(page, "Name")).toBeVisible();
      await expect(dialog(page).getByText(/isn't verified|nothing will be added/)).toHaveCount(0);
    });

    test("client checks stop the POST and name the field", async ({ page }) => {
      const backend = await mockBackend(page);
      await openApprove(page, "Window cleaning");

      await input(page, "Platform commission (%)").fill("100");
      await expect(
        dialog(page).getByText("Enter a price and a commission % to see the split."),
      ).toBeVisible();
      await input(page, "Name").fill("");
      await dialog(page)
        .getByRole("radiogroup", { name: "Price unit" })
        .getByText("Per sq ft", { exact: true })
        .click();
      await submit(page).click();

      await expect(dialog(page).getByText("Enter a name.")).toBeVisible();
      await expect(dialog(page).getByText("At least 0 and below 100.")).toBeVisible();
      await expect(dialog(page).getByText("Required for per sq ft.")).toBeVisible();
      await expect(input(page, "Name")).toBeFocused();
      expect(backend.posts).toEqual([]);
    });

    test("a refused name stays on that field and keeps the edits", async ({ page }) => {
      const backend = await mockBackend(page, {
        refuseOnce: {
          status: 409,
          json: {
            message: "A service named 'Window cleaning' already exists in this category",
            code: "CATALOG_NAME_TAKEN",
          },
        },
      });
      await openApprove(page, "Window cleaning");
      await input(page, "Platform commission (%)").fill("27.5");
      await submit(page).click();

      await expect(
        dialog(page).getByText("A service named 'Window cleaning' already exists in this category"),
      ).toBeVisible();
      await expect(input(page, "Name")).toBeFocused();
      await expect(input(page, "Platform commission (%)")).toHaveValue("27.5");
      // Not treated as stale: Approve is still there, not just Close.
      await expect(submit(page)).toBeEnabled();

      await input(page, "Name").fill("Window cleaning, outside only");
      await submit(page).click();
      await expect(dialog(page)).toHaveCount(0);
      expect(backend.posts).toHaveLength(2);
      expect(backend.posts[1].body).toMatchObject({
        name: "Window cleaning, outside only",
        commission_pct: 27.5,
      });
    });

    test("a 409 on Approve says someone else resolved it and refreshes", async ({ page }) => {
      const backend = await mockBackend(page, { conflictOnPost: true });
      await openApprove(page, "Window cleaning");
      const countsBefore = backend.countCalls();
      await submit(page).click();

      await expect(dialog(page).getByRole("alert")).toHaveText(
        "Someone else already resolved this request. The screen has been updated.",
      );
      // Only Close is left, so nothing can be sent twice.
      await expect(submit(page)).toHaveCount(0);
      await expect.poll(() => backend.countCalls()).toBeGreaterThan(countsBefore);

      await dialog(page).locator("form").getByRole("button", { name: "Close" }).click();
      await expect(dialog(page)).toHaveCount(0);
      await expect(
        nav(page).getByRole("link", { name: "Service requests, 2 pending" }),
      ).toBeVisible();
      await expect(pane(page).getByText("Resolved by someone else")).toBeVisible();
      expect(backend.posts).toHaveLength(1);
    });

    test("Cancel sends nothing, and a reopen starts from the proposal", async ({ page }) => {
      const backend = await mockBackend(page);
      await openApprove(page, "Window cleaning");
      await input(page, "Name").fill("Something else");
      await dialog(page).getByRole("button", { name: "Cancel" }).click();
      await expect(dialog(page)).toHaveCount(0);

      await pane(page).getByRole("button", { name: "Approve" }).click();
      await expect(input(page, "Name")).toHaveValue("Window cleaning");
      expect(backend.posts).toEqual([]);
    });
  });
}
