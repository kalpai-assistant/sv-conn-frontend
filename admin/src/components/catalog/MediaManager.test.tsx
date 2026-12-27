/**
 * The media manager on the service form (SVC-543), with fetch faked. Uploads
 * themselves run in e2e/catalog-media.spec.ts, where Chromium has a real canvas.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ServiceForm } from "@/components/catalog/ServiceForm";
import { MediaManager, SAVE_FIRST } from "@/components/catalog/MediaManager";
import { MAX_MEDIA, MEDIA_PATH, type AdminMediaRow } from "@/lib/catalog-media";
import type { CatalogCategoryNode, ServiceDetail } from "@/lib/catalog";
import { json, mockApi } from "@/test/harness";

vi.mock("@/lib/media-browser", () => ({
  prepareFile: vi.fn(() => new Promise(() => {})),
}));

const SERVICE = "s0000000-0000-4000-8000-000000000001";
const CATEGORY = "c0000000-0000-4000-8000-000000000001";

function row(id: string, extra: Partial<AdminMediaRow> = {}): AdminMediaRow {
  return {
    id,
    service_id: SERVICE,
    category_id: null,
    kind: "image",
    url: `https://cdn.test/${id}.webp`,
    s3_key: `catalog-media/service/${SERVICE}/${id}.webp`,
    poster_url: null,
    poster_s3_key: null,
    alt_text: null,
    width: 1600,
    height: 1200,
    duration_seconds: null,
    sort_order: 0,
    is_active: true,
    created_at: "2026-12-18T00:00:00Z",
    updated_at: "2026-12-18T00:00:00Z",
    ...extra,
  };
}

function detail(media: AdminMediaRow[]): ServiceDetail {
  return {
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
    description: null,
    created_at: "2026-11-01T00:00:00Z",
    updated_at: "2026-11-01T00:00:00Z",
    variants: [],
    priced_per_variant: false,
    media,
  };
}

const CATEGORIES: CatalogCategoryNode[] = [
  {
    id: CATEGORY,
    name: "Cleaning",
    slug: "cleaning",
    description: null,
    icon_key: null,
    sort_order: 0,
    is_active: true,
    parent_id: null,
    children: [],
    services: [],
  },
];

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("MediaManager", () => {
  it("asks to save first on the create form, with nothing to pick", () => {
    render(<MediaManager owner="service" ownerId={null} media={undefined} />);
    expect(screen.getByText(SAVE_FIRST)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add photos or videos" })).toBeNull();
  });

  /** FAILURE CAUGHT: the picker stays open at 20, and every pick is refused by
   * the backend one file at a time. */
  it("disables adding at 20 active, not counting hidden ones", () => {
    const rows = Array.from({ length: MAX_MEDIA }, (_, i) => row(`m${i}`, { sort_order: i }));
    const { unmount } = render(<MediaManager owner="service" ownerId={SERVICE} media={rows} />);
    expect(screen.getByText("20/20")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add photos or videos" })).toBeDisabled();
    unmount();

    rows[3] = row("m3", { is_active: false });
    render(<MediaManager owner="service" ownerId={SERVICE} media={rows} />);
    expect(screen.getByText("19/20")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add photos or videos" })).toBeEnabled();
    expect(screen.getByText("Hidden")).toBeInTheDocument();
  });

  it("puts Cover on the first active image, and names each control by its item", () => {
    const rows = [row("v", { kind: "video", duration_seconds: 12 }), row("p"), row("q")];
    render(<MediaManager owner="service" ownerId={SERVICE} media={rows} />);
    expect(screen.getAllByText("Cover")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Move video 1 left" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move photo 3 right" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move photo 2 left" })).toBeEnabled();
    expect(screen.getByLabelText("Video")).toHaveTextContent("12s");
  });

  /** FAILURE CAUGHT: every blur PATCHes (an audit row per tab-through), or an
   * edited caption is never sent. */
  it("saves alt text on blur, and only when it changed", async () => {
    const user = userEvent.setup();
    const api = mockApi({
      [`PATCH ${MEDIA_PATH}/p`]: () => json(row("p", { alt_text: "Pro cleaning a bathroom" })),
    });
    render(<MediaManager owner="service" ownerId={SERVICE} media={[row("p")]} />);
    const alt = screen.getByLabelText("Alt text for photo 1");
    await user.click(alt);
    await user.tab();
    expect(api.count(`PATCH ${MEDIA_PATH}/p`)).toBe(0);

    await user.click(alt);
    await user.type(alt, "  Pro cleaning a bathroom ");
    await user.tab();
    await screen.findByText("Saved.");
    expect(api.count(`PATCH ${MEDIA_PATH}/p`)).toBe(1);
    expect(JSON.parse(api.calls[0].init.body as string)).toEqual({
      alt_text: "Pro cleaning a bathroom",
    });
  });

  /** FAILURE CAUGHT: Delete fires straight away, or Keep still deletes. */
  it("deletes only after the confirm", async () => {
    const user = userEvent.setup();
    const api = mockApi({ [`DELETE ${MEDIA_PATH}/p`]: () => new Response(null, { status: 204 }) });
    render(<MediaManager owner="service" ownerId={SERVICE} media={[row("p"), row("q")]} />);

    await user.click(screen.getByRole("button", { name: "Delete photo 1" }));
    await user.click(screen.getByRole("button", { name: "Keep" }));
    expect(api.count(`DELETE ${MEDIA_PATH}/p`)).toBe(0);
    expect(screen.getByText("2/20")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Delete photo 1" }));
    await user.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(screen.getByText("1/20")).toBeInTheDocument());
    expect(api.count(`DELETE ${MEDIA_PATH}/p`)).toBe(1);
  });

  it("applies the order the backend answers with", async () => {
    const user = userEvent.setup();
    const api = mockApi({
      [`PUT ${MEDIA_PATH}/order`]: () => json([row("q", { kind: "video" }), row("p")]),
    });
    render(
      <MediaManager
        owner="service"
        ownerId={SERVICE}
        media={[row("p"), row("q", { kind: "video" })]}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Move video 2 left" }));
    await screen.findByRole("button", { name: "Move video 1 right" });
    expect(JSON.parse(api.calls[0].init.body as string)).toEqual({
      owner: "service",
      owner_id: SERVICE,
      ids: ["q", "p"],
    });
  });
});

describe("on the service form", () => {
  /** FAILURE CAUGHT: the manager sits inside the <form>, so Enter in a caption
   * (or any of its buttons) submits the service form. */
  it("Enter in a caption doesn't submit the service form", async () => {
    const user = userEvent.setup();
    mockApi({});
    render(
      <ServiceForm
        mode="edit"
        detail={detail([row("p")])}
        categories={CATEGORIES}
        onSaved={() => {}}
      />,
    );
    const alt = screen.getByLabelText("Alt text for photo 1");
    expect(alt.closest("form")).toBeNull();
    await user.type(alt, "{Enter}");
    expect(screen.queryByText("Nothing changed.")).toBeNull();
  });
});
