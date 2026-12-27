/**
 * SVC-545 / SVC-560: which branch the service-sheet banner renders.
 *
 * The detail's media win, and `media: []` means "nothing to show": art. The
 * deprecated banner URLs count only while the detail can't say: not landed
 * yet, or no `media` field (a backend without SVC-542). The old video is then
 * a one-item gallery, so the same video arriving in `media` keeps its slide.
 */
import { describe, expect, it } from "vitest";
import { bannerSource, oldBannerImage } from "@/lib/banner-source";
import type { Media } from "@/lib/mock-data";

const img = (id: string): Media => ({
  id,
  kind: "image",
  url: `https://cdn.test/${id}.jpg`,
  posterUrl: null,
  altText: null,
  width: null,
  height: null,
});
const vid = (id: string): Media => ({
  ...img(id),
  kind: "video",
  url: `https://cdn.test/${id}.mp4`,
  posterUrl: `https://cdn.test/${id}.jpg`,
});

const WITH_BANNER = {
  media: [] as Media[],
  bannerImageUrl: "https://cdn.test/old-banner.jpg",
  bannerVideoUrl: "https://cdn.test/old-banner.mp4",
};
/** The old video as the picker returns it: the row the migration copied, minus its id. */
const OLD_VIDEO_GALLERY = {
  kind: "gallery",
  media: [
    expect.objectContaining({ kind: "video", url: WITH_BANNER.bannerVideoUrl, posterUrl: null }),
  ],
};
const NO_BANNER = { media: [] as Media[], bannerImageUrl: null, bannerVideoUrl: null };

describe("bannerSource once the detail has landed", () => {
  // FAILURE CAUGHT: "missing" collapsed into [] (the mapMedia trap), so every
  // service on beta/production loses its curated banner video.
  it("media missing from the detail → the old video, as a one-item gallery", () => {
    expect(bannerSource(WITH_BANNER, {})).toEqual(OLD_VIDEO_GALLERY);
  });

  // FAILURE CAUGHT (SVC-560): a video the admin deleted or hid playing on,
  // because the backend still sends the old column.
  it("media: [] with old banner URLs → art", () => {
    expect(bannerSource(WITH_BANNER, { media: [] })).toEqual({ kind: "art" });
  });

  it("media: [] and no banner URLs → art", () => {
    expect(bannerSource(NO_BANNER, { media: [] })).toEqual({ kind: "art" });
  });

  it("media missing and no banner URLs → art", () => {
    expect(bannerSource(NO_BANNER, {})).toEqual({ kind: "art" });
  });

  // FAILURE CAUGHT: the gallery fed from the list (cover only) instead of the
  // detail, so a 4-item service shows one slide.
  it("media present → the gallery, in the detail's order", () => {
    const media = [img("a"), vid("v"), img("b"), img("c")];
    expect(bannerSource({ ...WITH_BANNER, media: [img("a")] }, { media })).toEqual({
      kind: "gallery",
      media,
    });
  });
});

describe("bannerSource before the detail lands (the sheet opens from the list cache)", () => {
  // FAILURE CAUGHT: the sheet opening on art and then swapping to the photo
  // the card already showed (a flash at the end of the hero morph).
  it("the list's cover → a one-slide gallery of that cover", () => {
    const cover = img("cover");
    expect(bannerSource({ ...NO_BANNER, media: [cover] }, undefined)).toEqual({
      kind: "gallery",
      media: [cover],
    });
  });

  it("no cover but an old video → that video, as a one-item gallery", () => {
    expect(bannerSource(WITH_BANNER, undefined)).toEqual(OLD_VIDEO_GALLERY);
  });

  it("no cover, no banner URLs → art", () => {
    expect(bannerSource(NO_BANNER, undefined)).toEqual({ kind: "art" });
  });

  it("a list entry that is a video is not a cover", () => {
    expect(bannerSource({ ...NO_BANNER, media: [vid("v")] }, undefined)).toEqual({ kind: "art" });
  });
});

describe("oldBannerImage", () => {
  // FAILURE CAUGHT (SVC-560): a banner image the admin deleted coming back as
  // the first picture of the art chain; or an older backend losing it.
  it("allowed until the detail lands and when media is missing, never once media is there", () => {
    expect(oldBannerImage(WITH_BANNER, undefined)).toBe(WITH_BANNER.bannerImageUrl);
    expect(oldBannerImage(WITH_BANNER, {})).toBe(WITH_BANNER.bannerImageUrl);
    expect(oldBannerImage(WITH_BANNER, { media: [] })).toBeUndefined();
    expect(oldBannerImage(WITH_BANNER, { media: [vid("v")] })).toBeUndefined();
  });
});
