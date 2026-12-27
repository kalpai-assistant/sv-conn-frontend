/**
 * SVC-545: which branch the service-sheet banner renders.
 *
 *   gallery — the service's photos and videos, in the backend's sort_order;
 *   art     — sub-category art → L1 art → the MediaThumb placeholder.
 *
 * Once the detail has landed, its `media` decides: items → gallery, `[]` →
 * art. SVC-542 copied the old banner URLs into `media`, so `[]` means they
 * were deleted or hidden (SVC-560, replacing R6 A9's fallback for `[]`).
 *
 * The deprecated `bannerVideoUrl` / `bannerImageUrl` (SVC-293) count only
 * while the detail can't say: before it lands, or when it has no `media` field
 * (a backend without SVC-542). The old video is then a one-item gallery, not
 * a branch of its own, so when the detail brings the same video its slide, and
 * the playing `<video>`, stay mounted. The old image stays a picture of the
 * art chain (`oldBannerImage`).
 *
 * Before the detail lands (the sheet paints from the list cache), the list's
 * cover comes first: the first active image, the same picture the card
 * showed, as a one-slide gallery. The list can't tell "video deleted" from
 * "video only", so a deleted video may show until the detail lands.
 */
import type { Media, Service } from "@/lib/mock-data";

export type BannerSource = { kind: "gallery"; media: Media[] } | { kind: "art" };

/** What the banner reads from the detail. `undefined` = not landed yet;
 *  `media` undefined = the field was missing from the response. */
export type BannerDetail = { media?: Media[] };

type BannerService = Pick<Service, "media" | "bannerImageUrl" | "bannerVideoUrl">;

// TODO(E4 follow-up): remove once catalog_media has been on main a week
function oldVideo(url: string): Media {
  return {
    id: url,
    kind: "video",
    url,
    posterUrl: null,
    altText: null,
    width: null,
    height: null,
  };
}

/** The deprecated banner image, while the detail can't say what there is. */
// TODO(E4 follow-up): remove once catalog_media has been on main a week
export function oldBannerImage(
  service: BannerService,
  detail: BannerDetail | undefined,
): string | undefined {
  return detail?.media === undefined ? (service.bannerImageUrl ?? undefined) : undefined;
}

export function bannerSource(
  service: BannerService,
  detail: BannerDetail | undefined,
): BannerSource {
  if (detail === undefined) {
    const cover = (service.media ?? []).find((m) => m.kind === "image");
    if (cover) return { kind: "gallery", media: [cover] };
  }
  const media = detail?.media ?? (service.bannerVideoUrl ? [oldVideo(service.bannerVideoUrl)] : []);
  return media.length > 0 ? { kind: "gallery", media } : { kind: "art" };
}
