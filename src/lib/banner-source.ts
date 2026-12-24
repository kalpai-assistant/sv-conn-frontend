/**
 * SVC-545: which branch the service-sheet banner renders.
 *
 *   gallery — the service's photos and videos, in the backend's sort_order;
 *   legacy  — the deprecated `bannerVideoUrl` / `bannerImageUrl` (SVC-293);
 *   art     — sub-category art → L1 art → the MediaThumb placeholder.
 *
 * Once the detail has landed: `media` with items → gallery. With none (no
 * `media` field, from a backend without SVC-542, or `media: []`) → legacy
 * when the service still has banner URLs, else art.
 *
 * R6 A9, Tushar's call: the old banner is kept until media is uploaded, so
 * `[]` reads the banner URLs too. SVC-545 Do 4 said "only if media is
 * missing"; keeping them for `[]` means the gap below and the landed detail
 * agree, with no swap from banner to art.
 *
 * Before it lands (the sheet paints from the list cache), the banner shows
 * what the list knows: its cover (the first active image, the same picture
 * the card showed) as a one-slide gallery, else the banner URLs, else art.
 */
import type { Media, Service } from "@/lib/mock-data";

export type BannerSource =
  { kind: "gallery"; media: Media[] } | { kind: "legacy" } | { kind: "art" };

/** What the banner reads from the detail. `undefined` = not landed yet;
 *  `media` undefined = the field was missing from the response. */
export type BannerDetail = { media?: Media[] };

type BannerService = Pick<Service, "media" | "bannerImageUrl" | "bannerVideoUrl">;

// TODO(E4 follow-up): remove once catalog_media has been on main a week
function legacyOr(service: BannerService): BannerSource {
  return service.bannerVideoUrl || service.bannerImageUrl ? { kind: "legacy" } : { kind: "art" };
}

export function bannerSource(
  service: BannerService,
  detail: BannerDetail | undefined,
): BannerSource {
  if (detail === undefined) {
    const cover = (service.media ?? []).find((m) => m.kind === "image");
    return cover ? { kind: "gallery", media: [cover] } : legacyOr(service);
  }
  const media = detail.media ?? [];
  return media.length > 0 ? { kind: "gallery", media } : legacyOr(service);
}
