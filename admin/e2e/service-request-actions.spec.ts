/**
 * The two service request rejects in a real browser, with the API mocked (SVC-442).
 * The mock follows the "Service requests" section of the backend's ADMIN.md: each
 * POST returns the updated detail, and the list, the detail and the pending count
 * all read one in-memory store, so a refresh after an action shows what changed.
 * Each flow runs in both colour schemes, because night mode only swaps tokens.
 */
import { expect, test, type Page } from "@playwright/test";

const TOKEN_KEY = "eazyserv-admin:session_token";

type Status = "PENDING" | "REJECTED_WITH_REASON" | "REJECTED_WITH_RECOMMENDATION" | "APPROVED";

interface StoredRequest {
  id: string;
  status: Status;
  proposed_name: string;
  sp_display_name: string;
  created_at: string;
  rejection_reason: string | null;
  recommended_service_id: string | null;
  recommended_service_name: string | null;
  resolved_at: string | null;
}

const SIMILAR = [
  ["s-glass", "Window & glass cleaning", 499, "PER_VISIT", 0.78],
  ["s-facade", "Facade washing", 2499, "PER_VISIT", 0.55],
  ["s-deep", "Deep cleaning", 1499.5, "PER_SQFT", 0.42],
  ["s-fourth", "Balcony cleaning", 399, "PER_VISIT", 0.31],
] as const;

const SEARCH_HITS = [
  {
    service_id: "s-bath",
    service_name: "Bathroom deep clean",
    category_name: "Cleaning",
    base_price: 899,
    price_unit: "PER_VISIT",
  },
  {
    service_id: "s-tiles",
    service_name: "Bathroom tile grouting",
    category_name: "Repairs",
    base_price: 1299,
    price_unit: "PER_VISIT",
  },
];

function fresh(): StoredRequest[] {
  const base = {
    status: "PENDING" as Status,
    rejection_reason: null,
    recommended_service_id: null,
    recommended_service_name: null,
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
      id: "sr-sofa",
      proposed_name: "Sofa steam wash",
      sp_display_name: "Meera Home Care",
      created_at: "2026-11-25T09:30:00Z",
    },
  ];
}

function listRow(r: StoredRequest) {
  return {
    id: r.id,
    status: r.status,
    proposed_name: r.proposed_name,
    category_id: "c-cleaning",
    category_name: "Cleaning",
    sp_user_id: `u-${r.id}`,
    sp_display_name: r.sp_display_name,
    created_at: r.created_at,
  };
}

function detail(r: StoredRequest) {
  const pending = r.status === "PENDING";
  return {
    ...listRow(r),
    proposed_description: "Clean indoor and outdoor windows, up to the 2nd floor.",
    proposed_price: 299,
    proposed_price_unit: "PER_VISIT",
    sp: {
      user_id: `u-${r.id}`,
      display_name: r.sp_display_name,
      business_name: r.sp_display_name,
      name: "Rakesh",
      phone: "+919800000001",
      kyc_status: "verified",
      is_active: true,
    },
    rejection_reason: r.rejection_reason,
    recommended_service_id: r.recommended_service_id,
    recommended_service_name: r.recommended_service_name,
    created_service_id: null,
    created_service_name: null,
    resolved_at: r.resolved_at,
    similar_services: pending
      ? SIMILAR.map(([service_id, service_name, base_price, price_unit, score]) => ({
          service_id,
          service_name,
          category_name: "Cleaning",
          score,
          base_price,
          price_unit,
        }))
      : [],
    similar_pending: [],
  };
}

interface Options {
  /** Answer the next POST with a 409, as if another admin resolved it first. */
  conflictOnPost?: boolean;
}

async function mockBackend(page: Page, options: Options = {}) {
  const store = fresh();
  const posts: { path: string; body: unknown }[] = [];
  const searches: string[] = [];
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
    if (path === "/service-requests/service-search") {
      const q = url.searchParams.get("q") ?? "";
      searches.push(q);
      return route.fulfill({ json: q.toLowerCase().startsWith("bath") ? SEARCH_HITS : [] });
    }
    if (path === "/service-requests") {
      const status = url.searchParams.get("status");
      const rows = store.filter((r) =>
        status === "pending"
          ? r.status === "PENDING"
          : status === "rejected"
            ? r.status.startsWith("REJECTED")
            : true,
      );
      return route.fulfill({ json: rows.map(listRow) });
    }
    const action = path.match(
      /^\/service-requests\/([\w-]+)\/(reject|reject-with-recommendation)$/,
    );
    if (action && request.method() === "POST") {
      const body = request.postDataJSON();
      posts.push({ path, body });
      const row = store.find((r) => r.id === action[1]);
      if (!row) {
        return route.fulfill({ status: 404, json: { code: "SERVICE_REQUEST_NOT_FOUND" } });
      }
      if (options.conflictOnPost) {
        // Another admin got there first.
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
      row.resolved_at = "2026-11-29T09:30:00Z";
      if (action[2] === "reject") {
        row.status = "REJECTED_WITH_REASON";
        row.rejection_reason = body.reason;
      } else {
        const service = [
          ...SEARCH_HITS,
          ...SIMILAR.map(([id, name]) => ({ service_id: id, service_name: name })),
        ].find((s) => s.service_id === body.recommended_service_id);
        row.status = "REJECTED_WITH_RECOMMENDATION";
        row.recommended_service_id = body.recommended_service_id;
        row.recommended_service_name = service?.service_name ?? null;
      }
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
  return { posts, searches, countCalls: () => countCalls };
}

const pane = (page: Page) => page.getByRole("region", { name: "Service request detail" });
const queue = (page: Page) => page.getByRole("region", { name: "Service request queue" });
const nav = (page: Page) => page.getByRole("navigation", { name: "Admin sections" });
const dialog = (page: Page) => page.getByRole("dialog");
const picker = (page: Page) => dialog(page).getByRole("group", { name: "Services to recommend" });

async function openWindow(page: Page) {
  await page.goto("/operator/service-requests");
  await expect(nav(page).getByRole("link", { name: "Service requests, 2 pending" })).toBeVisible();
  await queue(page)
    .getByRole("button", { name: /Window cleaning/ })
    .click();
  await expect(pane(page).getByRole("heading", { name: "Window cleaning" })).toBeVisible();
}

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`in ${colorScheme} mode`, () => {
    test.use({ colorScheme, viewport: { width: 1280, height: 800 } });

    test("reject with reason checks the reason, posts it trimmed, and updates everything", async ({
      page,
    }) => {
      const backend = await mockBackend(page);
      await openWindow(page);

      await pane(page).getByRole("button", { name: "Reject with reason" }).click();
      await expect(
        dialog(page).getByRole("heading", { name: "Reject: Window cleaning" }),
      ).toBeVisible();
      const reason = dialog(page).getByLabel("Reason (shown to SP)");

      // Empty, then whitespace only: an inline error, and nothing sent.
      await dialog(page).getByRole("button", { name: "Reject" }).click();
      await expect(dialog(page).getByRole("alert")).toHaveText(
        "Enter a reason. The SP will see it.",
      );
      await reason.fill("   \n  ");
      await dialog(page).getByRole("button", { name: "Reject" }).click();
      await expect(dialog(page).getByRole("alert")).toBeVisible();
      expect(backend.posts).toEqual([]);

      await reason.fill("  We already list Window & glass cleaning.  \n");
      await dialog(page).getByRole("button", { name: "Reject" }).click();

      await expect(dialog(page)).toHaveCount(0);
      expect(backend.posts).toEqual([
        {
          path: "/service-requests/sr-window/reject",
          body: { reason: "We already list Window & glass cleaning." },
        },
      ]);
      await expect(pane(page).getByText("Rejection reason")).toBeVisible();
      await expect(pane(page).getByText("We already list Window & glass cleaning.")).toBeVisible();
      await expect(pane(page).getByRole("region", { name: "Actions" })).toHaveCount(0);

      // The queue and the badge refetched.
      await expect(
        nav(page).getByRole("link", { name: "Service requests, 1 pending" }),
      ).toBeVisible();
      await expect(queue(page).getByRole("button", { name: /Window cleaning/ })).toHaveCount(0);
      await page
        .getByRole("navigation", { name: "Service request filters" })
        .getByRole("link", { name: "Rejected" })
        .click();
      await expect(queue(page).getByRole("button", { name: /Window cleaning/ })).toBeVisible();
    });

    test("reject with recommendation opens on 3 suggestions, searches, and posts the pick", async ({
      page,
    }) => {
      const backend = await mockBackend(page);
      await openWindow(page);

      await pane(page).getByRole("button", { name: "Reject with recommendation" }).click();
      await expect(
        dialog(page).getByRole("heading", {
          name: "Recommend an existing service for: Window cleaning",
        }),
      ).toBeVisible();

      // The top 3 of the 4 similar services, nothing picked, Recommend disabled.
      const options = picker(page).getByRole("radio");
      await expect(options).toHaveCount(3);
      await expect(picker(page).getByRole("listitem").nth(0)).toHaveText(
        "Window & glass cleaning · Cleaning · ₹499 per visit",
      );
      await expect(picker(page).getByText("Balcony cleaning")).toHaveCount(0);
      for (const option of await options.all()) {
        await expect(option).not.toBeChecked();
      }
      const recommend = dialog(page).getByRole("button", { name: "Recommend" });
      await expect(recommend).toBeDisabled();

      // One character keeps the suggestions and asks nothing.
      const search = dialog(page).getByLabel("Search the catalog");
      await search.fill("b");
      await expect(options).toHaveCount(3);
      await search.fill("bath");
      await expect(picker(page).getByRole("radio", { name: /Bathroom deep clean/ })).toBeVisible();
      await expect(options).toHaveCount(2);
      expect(backend.searches).toEqual(["bath"]);

      // Clearing it brings the suggestions back.
      await search.fill("");
      await expect(options).toHaveCount(3);
      await expect(picker(page).getByText("Window & glass cleaning")).toBeVisible();

      await search.fill("bath");
      await picker(page)
        .getByRole("radio", { name: /Bathroom tile grouting/ })
        .check();
      await expect(recommend).toBeEnabled();
      await recommend.click();

      await expect(dialog(page)).toHaveCount(0);
      expect(backend.posts).toEqual([
        {
          path: "/service-requests/sr-window/reject-with-recommendation",
          body: { recommended_service_id: "s-tiles" },
        },
      ]);
      await expect(
        pane(page).getByText("Rejected: the SP was pointed at Bathroom tile grouting"),
      ).toBeVisible();
      await expect(
        nav(page).getByRole("link", { name: "Service requests, 1 pending" }),
      ).toBeVisible();
    });

    test("a search with no hits says so", async ({ page }) => {
      await mockBackend(page);
      await openWindow(page);
      await pane(page).getByRole("button", { name: "Reject with recommendation" }).click();

      await dialog(page).getByLabel("Search the catalog").fill("zzzz");
      await expect(picker(page).getByText("No active service matches.")).toBeVisible();
      await expect(picker(page).getByRole("radio")).toHaveCount(0);
    });

    for (const action of ["Reject with reason", "Reject with recommendation"] as const) {
      test(`a 409 on "${action}" says someone else resolved it and refreshes`, async ({ page }) => {
        const backend = await mockBackend(page, { conflictOnPost: true });
        await openWindow(page);
        const countsBefore = backend.countCalls();

        await pane(page).getByRole("button", { name: action }).click();
        if (action === "Reject with reason") {
          await dialog(page).getByLabel("Reason (shown to SP)").fill("Duplicate");
          await dialog(page).getByRole("button", { name: "Reject" }).click();
        } else {
          await picker(page).getByRole("radio").first().check();
          await dialog(page).getByRole("button", { name: "Recommend" }).click();
        }

        await expect(dialog(page).getByRole("alert")).toHaveText(
          "Someone else already resolved this request. The screen has been updated.",
        );
        // Only Close is left, so nothing can be sent twice.
        await expect(
          dialog(page).getByRole("button", { name: /^(Reject|Recommend)$/ }),
        ).toHaveCount(0);
        // Behind the dialog (aria-hidden while it's open): the badge refetched.
        await expect.poll(() => backend.countCalls()).toBeGreaterThan(countsBefore);

        // Scoped to the form: the dialog's own X button is also named "Close".
        await dialog(page).locator("form").getByRole("button", { name: "Close" }).click();
        await expect(dialog(page)).toHaveCount(0);
        await expect(
          nav(page).getByRole("link", { name: "Service requests, 1 pending" }),
        ).toBeVisible();
        await expect(pane(page).getByText("Resolved by someone else")).toBeVisible();
        await expect(queue(page).getByRole("button", { name: /Window cleaning/ })).toHaveCount(0);
        expect(backend.posts).toHaveLength(1);
      });
    }

    test("Cancel and Esc close a dialog without sending anything", async ({ page }) => {
      const backend = await mockBackend(page);
      await openWindow(page);

      await pane(page).getByRole("button", { name: "Reject with reason" }).click();
      await dialog(page).getByLabel("Reason (shown to SP)").fill("Not sending this");
      await dialog(page).getByRole("button", { name: "Cancel" }).click();
      await expect(dialog(page)).toHaveCount(0);

      await pane(page).getByRole("button", { name: "Reject with recommendation" }).click();
      await picker(page).getByRole("radio").first().check();
      await page.keyboard.press("Escape");
      await expect(dialog(page)).toHaveCount(0);

      // Reopened, it starts clean: no reason kept, nothing picked.
      await pane(page).getByRole("button", { name: "Reject with reason" }).click();
      await expect(dialog(page).getByLabel("Reason (shown to SP)")).toHaveValue("");
      await page.keyboard.press("Escape");
      await pane(page).getByRole("button", { name: "Reject with recommendation" }).click();
      await expect(dialog(page).getByRole("button", { name: "Recommend" })).toBeDisabled();
      await page.keyboard.press("Escape");
      await expect(dialog(page)).toHaveCount(0);

      expect(backend.posts).toEqual([]);
      await expect(pane(page).getByRole("region", { name: "Actions" })).toBeVisible();
    });

    test("the keyboard reaches the picker, picks a row and submits", async ({ page }) => {
      const backend = await mockBackend(page);
      await openWindow(page);
      await pane(page).getByRole("button", { name: "Reject with recommendation" }).click();

      const search = dialog(page).getByLabel("Search the catalog");
      await search.focus();
      // Tab moves from the search box into the radio group, and the arrow keys
      // move the pick along it.
      await page.keyboard.press("Tab");
      const first = picker(page).getByRole("radio").nth(0);
      await expect(first).toBeFocused();
      await page.keyboard.press("Space");
      await expect(first).toBeChecked();
      await page.keyboard.press("ArrowDown");
      await expect(picker(page).getByRole("radio").nth(1)).toBeChecked();
      await page.keyboard.press("Enter");

      await expect(dialog(page)).toHaveCount(0);
      expect(backend.posts).toEqual([
        {
          path: "/service-requests/sr-window/reject-with-recommendation",
          body: { recommended_service_id: "s-facade" },
        },
      ]);
    });

    test("a resolution never shows under another request", async ({ page }) => {
      await mockBackend(page);
      await openWindow(page);
      await pane(page).getByRole("button", { name: "Reject with reason" }).click();
      await dialog(page).getByLabel("Reason (shown to SP)").fill("Only for the window one");
      await dialog(page).getByRole("button", { name: "Reject" }).click();
      await expect(pane(page).getByText("Only for the window one")).toBeVisible();

      await queue(page)
        .getByRole("button", { name: /Sofa steam wash/ })
        .click();
      await expect(pane(page).getByRole("heading", { name: "Sofa steam wash" })).toBeVisible();
      await expect(pane(page).getByText("Only for the window one")).toHaveCount(0);
      await expect(pane(page).getByRole("button", { name: "Reject with reason" })).toBeVisible();
    });
  });
}
