/**
 * The media manager (SVC-543) in real Chromium: the canvas resize, the WebP
 * encode and the <video> poster run for real here, which jsdom can't do. The
 * admin API is mocked with state, following app/services/catalog_media_service.py
 * (keys under the owner's folder, register checks the stored object, 20 active,
 * the order must name every item), so a reload shows what really persisted. S3
 * is mocked too: a PUT stores the bytes and a GET serves them back, so the
 * thumbnails show the very WebP the browser made.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test, type Page } from "@playwright/test";

const TOKEN_KEY = "eazyserv-admin:session_token";
const S3 = "https://s3.mock.test/bucket/";
const SERVICE = "s-bath";
const CATEGORY = "c-clean";
const CREATED = "2026-12-01T04:30:00Z";
const VIDEO = readFileSync(fileURLToPath(new URL("./fixtures/clip-vp9.mp4", import.meta.url)));

type Json = Record<string, unknown>;

interface Media {
  id: string;
  service_id: string | null;
  category_id: string | null;
  kind: "image" | "video";
  url: string;
  s3_key: string;
  poster_url: string | null;
  poster_s3_key: string | null;
  alt_text: string | null;
  width: number | null;
  height: number | null;
  duration_seconds: number | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

const refusal = (status: number, code: string, message = code) => ({
  status,
  json: { error: true, message, code, details: null },
});

function stored(id: string, sort_order: number, extra: Partial<Media> = {}): Media {
  const key = `catalog-media/service/${SERVICE}/${id}.webp`;
  return {
    id,
    service_id: SERVICE,
    category_id: null,
    kind: "image",
    url: `${S3}${key}`,
    s3_key: key,
    poster_url: null,
    poster_s3_key: null,
    alt_text: null,
    width: 1600,
    height: 1200,
    duration_seconds: null,
    sort_order,
    is_active: true,
    created_at: CREATED,
    updated_at: CREATED,
    ...extra,
  };
}

async function mockBackend(page: Page, initial: Media[] = []) {
  let media = [...initial];
  const objects = new Map<string, { body: Buffer; type: string }>();
  const uploadUrls: Json[] = [];
  const registers: Json[] = [];
  const puts: { key: string; type: string; size: number }[] = [];
  const failPuts = { video: 0 };
  let n = 0;

  const ordered = () => [...media].sort((a, b) => a.sort_order - b.sort_order);
  const service = {
    id: SERVICE,
    category_id: CATEGORY,
    name: "Bathroom cleaning",
    price_unit: "PER_VISIT",
    min_qty: null,
    base_price: 499,
    duration_minutes: 60,
    icon_key: null,
    is_active: true,
    active_variant_count: 1,
    active_bookings: 0,
  };

  await page.addInitScript(
    ([key, token]) => window.sessionStorage.setItem(key, token),
    [TOKEN_KEY, "session-1"],
  );

  await page.route(`${S3}**`, async (route) => {
    const request = route.request();
    const key = new URL(request.url()).pathname.replace("/bucket/", "");
    const cors = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "PUT, GET",
      "Access-Control-Allow-Headers": "content-type",
    };
    if (request.method() === "OPTIONS") return route.fulfill({ status: 200, headers: cors });
    if (request.method() === "PUT") {
      const type = (await request.headerValue("content-type")) ?? "";
      if (type === "video/mp4" && failPuts.video > 0) {
        failPuts.video -= 1;
        return route.fulfill({ status: 500, headers: cors });
      }
      const body = request.postDataBuffer() ?? Buffer.alloc(0);
      objects.set(key, { body, type });
      puts.push({ key, type, size: body.length });
      return route.fulfill({ status: 200, headers: cors });
    }
    const object = objects.get(key);
    if (!object) return route.fulfill({ status: 404 });
    return route.fulfill({ status: 200, body: object.body, contentType: object.type });
  });

  await page.route("**/api/v1/admin/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^\/api\/v1\/admin/, "");
    const method = request.method();
    const body = (method === "GET" || method === "DELETE" ? null : request.postDataJSON()) as Json;
    const active = () => media.filter((m) => m.is_active).length;

    if (path === "/auth/me") {
      return route.fulfill({
        json: { id: "a1", email: "ops@eazyserv.local", role: "ops", last_login_at: null },
      });
    }
    if (path === "/catalog") {
      return route.fulfill({
        json: {
          categories: [
            {
              id: CATEGORY,
              name: "Cleaning",
              slug: "cleaning",
              description: null,
              icon_key: null,
              sort_order: 0,
              is_active: true,
              parent_id: null,
              created_at: CREATED,
              children: [],
              services: [service],
            },
          ],
        },
      });
    }
    if (path === `/catalog/services/${SERVICE}` && method === "GET") {
      return route.fulfill({
        json: {
          ...service,
          description: null,
          created_at: CREATED,
          updated_at: CREATED,
          variants: [],
          priced_per_variant: false,
          media: ordered(),
        },
      });
    }
    if (path === "/catalog/media/upload-url") {
      uploadUrls.push(body);
      if (active() >= 20) return route.fulfill(refusal(422, "MEDIA_LIMIT_REACHED"));
      n += 1;
      const ext = body.kind === "video" ? "mp4" : "webp";
      const key = `catalog-media/${body.owner}/${body.owner_id}/k${n}.${ext}`;
      return route.fulfill({
        json: {
          upload_url: `${S3}${key}?X-Amz-Signature=sig${n}`,
          s3_key: key,
          public_url: `${S3}${key}`,
          expires_in: 900,
        },
      });
    }
    if (path === "/catalog/media" && method === "POST") {
      registers.push(body);
      for (const key of [body.s3_key, body.poster_s3_key].filter(Boolean) as string[]) {
        if (!key.startsWith(`catalog-media/service/${SERVICE}/`)) {
          return route.fulfill(refusal(422, "MEDIA_KEY_INVALID"));
        }
        if (!objects.has(key)) return route.fulfill(refusal(422, "MEDIA_NOT_UPLOADED"));
      }
      if (active() >= 20) return route.fulfill(refusal(422, "MEDIA_LIMIT_REACHED"));
      const key = String(body.s3_key);
      const poster = (body.poster_s3_key as string | undefined) ?? null;
      const row = stored(`m${n}`, Math.max(-1, ...media.map((m) => m.sort_order)) + 1, {
        kind: body.kind as Media["kind"],
        s3_key: key,
        url: `${S3}${key}`,
        poster_s3_key: poster,
        poster_url: poster ? `${S3}${poster}` : null,
        width: body.width as number,
        height: body.height as number,
        duration_seconds: (body.duration_seconds as number | undefined) ?? null,
      });
      media.push(row);
      return route.fulfill({ status: 201, json: row });
    }
    if (path === "/catalog/media/order" && method === "PUT") {
      const ids = body.ids as string[];
      if (ids.length !== media.length || !media.every((m) => ids.includes(m.id))) {
        return route.fulfill(refusal(422, "MEDIA_ORDER_MISMATCH"));
      }
      for (const m of media) m.sort_order = ids.indexOf(m.id);
      return route.fulfill({ json: ordered() });
    }
    const one = path.match(/^\/catalog\/media\/([^/]+)$/);
    if (one) {
      const found = media.find((m) => m.id === one[1]);
      if (!found) return route.fulfill(refusal(404, "MEDIA_NOT_FOUND"));
      if (method === "PATCH") {
        found.alt_text = ((body.alt_text as string | null) ?? "").trim() || null;
        return route.fulfill({ json: found });
      }
      media = media.filter((m) => m.id !== found.id);
      return route.fulfill({ status: 204 });
    }
    return route.fulfill(refusal(500, "UNMOCKED", `${method} ${path}`));
  });

  return { uploadUrls, registers, puts, failPuts, media: () => ordered() };
}

/** A PNG of the given size, drawn by the page's own canvas. */
async function png(page: Page, width: number, height: number): Promise<Buffer> {
  const data = await page.evaluate(
    ([w, h]) => {
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const context = canvas.getContext("2d")!;
      context.fillStyle = "#3b82f6";
      context.fillRect(0, 0, w, h);
      context.fillStyle = "#f59e0b";
      context.fillRect(w / 4, h / 4, w / 2, h / 2);
      return canvas.toDataURL("image/png").split(",")[1];
    },
    [width, height],
  );
  return Buffer.from(data, "base64");
}

const manager = (page: Page) => page.getByRole("region", { name: "Photos and videos" });
const grid = (page: Page) => page.getByRole("list", { name: "Photos and videos, in order" });
const fileInput = (page: Page) => page.getByTestId("media-file-input");
const horizontalOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.use({ viewport: { width: 1280, height: 900 } });

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`in ${colorScheme} mode`, () => {
    test.use({ colorScheme });

    test("uploads photos and a video, retries a failure, reorders, captions, deletes, and it all persists", async ({
      page,
    }) => {
      const api = await mockBackend(page);
      api.failPuts.video = 1;
      await page.goto(`/operator/catalog/services/${SERVICE}`);
      await expect(manager(page)).toBeVisible();
      await expect(manager(page).getByText("0/20")).toBeVisible();
      await expect(manager(page).getByText(/^Photos: landscape 4:3 or square/)).toBeVisible();

      const big = await png(page, 3000, 2000);
      const small = await png(page, 800, 600);
      await fileInput(page).setInputFiles([
        { name: "big.png", mimeType: "image/png", buffer: big },
        { name: "small.png", mimeType: "image/png", buffer: small },
        { name: "clip.mp4", mimeType: "video/mp4", buffer: VIDEO },
      ]);

      // The video's PUT fails once; the photos finish anyway.
      const uploads = page.getByRole("list", { name: "Uploads" });
      await expect(uploads.getByText("Failed —")).toBeVisible();
      await expect(grid(page).getByRole("listitem")).toHaveCount(2);
      await expect(manager(page).getByText("2/20")).toBeVisible();
      const urlsBeforeRetry = api.uploadUrls.length;
      await page.getByRole("button", { name: "Retry clip.mp4" }).click();
      await expect(grid(page).getByRole("listitem")).toHaveCount(3);
      await expect(uploads).toHaveCount(0);
      await expect(manager(page).getByText("3/20")).toBeVisible();
      // The retry asked for new URLs (poster and video), never reusing the first.
      expect(api.uploadUrls.length).toBe(urlsBeforeRetry + 2);

      // Every photo went up as WebP, scaled to 1600 on its longest edge, never up.
      const images = api.registers.filter((r) => r.kind === "image");
      expect(images.map((r) => [r.width, r.height]).sort()).toEqual([
        [1600, 1067],
        [800, 600],
      ]);
      const imagePuts = api.puts.filter((p) => !p.key.endsWith(".mp4"));
      expect(imagePuts.every((p) => p.type === "image/webp")).toBe(true);
      // The video kept its bytes, and its poster went up as its own WebP first.
      const video = api.registers.find((r) => r.kind === "video")!;
      expect(video).toMatchObject({ width: 320, height: 180, duration_seconds: 3 });
      expect(String(video.poster_s3_key)).toMatch(/\.webp$/);
      expect(api.puts.find((p) => p.key === video.s3_key)).toMatchObject({
        type: "video/mp4",
        size: VIDEO.length,
      });
      // The thumbnails are the browser's own WebP, served back and decoded.
      const thumbs = grid(page).locator("img");
      await expect(thumbs).toHaveCount(3);
      for (const img of await thumbs.all()) {
        await expect
          .poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth))
          .toBeGreaterThan(0);
      }

      // The video came last; move it to the front. The cover stays on a photo.
      await expect(grid(page).getByLabel("Video", { exact: true })).toHaveText("3s");
      await page.getByRole("button", { name: "Move video 3 left" }).click();
      await page.getByRole("button", { name: "Move video 2 left" }).click();
      await expect(page.getByRole("button", { name: "Move video 1 right" })).toBeVisible();
      const tiles = grid(page).getByRole("listitem");
      await expect(tiles.nth(0).getByText("Cover")).toHaveCount(0);
      await expect(tiles.nth(1).getByText("Cover")).toBeVisible();

      const alt = page.getByLabel("Alt text for photo 3");
      await alt.fill("Pro cleaning a bathroom");
      await alt.press("Tab");
      await expect(tiles.nth(2).getByText("Saved.")).toBeVisible();

      // Delete the cover: the other photo takes over.
      await page.getByRole("button", { name: "Delete photo 2" }).click();
      await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
      await expect(tiles).toHaveCount(2);
      await expect(manager(page).getByText("2/20")).toBeVisible();

      await page.reload();
      await expect(grid(page).getByRole("listitem")).toHaveCount(2);
      const after = grid(page).getByRole("listitem");
      await expect(after.nth(0).getByLabel("Video", { exact: true })).toBeVisible();
      await expect(after.nth(1).getByText("Cover")).toBeVisible();
      await expect(page.getByLabel("Alt text for photo 2")).toHaveValue("Pro cleaning a bathroom");
      expect(await horizontalOverflow(page)).toBe(0);
      // The edit card is narrow: every tile control must sit wholly inside its
      // tile, not be clipped by it (the first build hid Move right and Delete).
      const clipped = await grid(page).evaluate((list) =>
        Array.from(list.querySelectorAll(":scope > li")).flatMap((tile) => {
          const box = tile.getBoundingClientRect();
          return Array.from(tile.querySelectorAll("button, input"))
            .filter((control) => {
              const r = control.getBoundingClientRect();
              return r.left < box.left || r.right > box.right || r.width < 24;
            })
            .map((control) => control.getAttribute("aria-label") ?? control.id);
        }),
      );
      expect(clipped).toEqual([]);
    });
  });
}

test("stops at 20: the extra files are skipped, then adding is off", async ({ page }) => {
  const existing = Array.from({ length: 19 }, (_, i) => stored(`old${i}`, i));
  existing.push(stored("hidden", 19, { is_active: false }));
  const api = await mockBackend(page, existing);
  await page.goto(`/operator/catalog/services/${SERVICE}`);
  await expect(manager(page).getByText("19/20")).toBeVisible();
  await expect(grid(page).getByText("Hidden")).toBeVisible();

  const one = await png(page, 400, 300);
  await fileInput(page).setInputFiles([
    { name: "a.png", mimeType: "image/png", buffer: one },
    { name: "b.png", mimeType: "image/png", buffer: one },
    { name: "c.png", mimeType: "image/png", buffer: one },
  ]);
  await expect(manager(page).getByText("Only 1 more fit, so 2 files were skipped.")).toBeVisible();
  await expect(manager(page).getByText("20/20")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add photos or videos" })).toBeDisabled();
  await expect(grid(page).getByRole("listitem")).toHaveCount(21);
  expect(api.registers).toHaveLength(1);
});

test("a file the browser can't read, or a video that isn't mp4, fails up front with no Retry", async ({
  page,
}) => {
  const api = await mockBackend(page);
  await page.goto(`/operator/catalog/services/${SERVICE}`);
  await expect(manager(page)).toBeVisible();
  await fileInput(page).setInputFiles([
    { name: "phone.heic", mimeType: "image/heic", buffer: Buffer.from("not really an image") },
    { name: "clip.mov", mimeType: "video/quicktime", buffer: Buffer.from("mov") },
  ]);
  await expect(manager(page).getByText("clip.mov isn't an mp4. Videos must be mp4.")).toBeVisible();
  await expect(manager(page).getByText(/phone\.heic can't be read in this browser/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Retry phone.heic" })).toHaveCount(0);
  await page.getByRole("button", { name: "Remove phone.heic from the list" }).click();
  await expect(page.getByRole("list", { name: "Uploads" })).toHaveCount(0);
  expect(api.uploadUrls).toHaveLength(0);
});

test("the create form asks to save first", async ({ page }) => {
  await mockBackend(page);
  await page.goto(`/operator/catalog/services/new?category=${CATEGORY}`);
  await expect(manager(page).getByText("Save first to add photos")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add photos or videos" })).toHaveCount(0);
});
