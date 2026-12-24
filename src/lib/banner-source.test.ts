/**
 * SVC-545: which branch the service-sheet banner renders.
 *
 * The rule the ticket hinges on (Do 4): the deprecated banner URLs are used
 * only when the detail response has no `media` field at all (a backend
 * without SVC-542, i.e. beta and production today). `media: []` from a new
 * backend means "no media": the art chain, even if old banner URLs linger.
 */
import { describe, expect, it } from "vitest";
import { bannerSource } from "@/lib/banner-source";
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
const NO_BANNER = { media: [] as Media[], bannerImageUrl: null, bannerVideoUrl: null };

describe("bannerSource once the detail has landed", () => {
  // FAILURE CAUGHT: "missing" collapsed into [] (the mapMedia trap), so every
  // service on beta/production loses its curated banner video.
  it("media missing from the detail → legacy (the banner URLs)", () => {
    expect(bannerSource(WITH_BANNER, {})).toEqual({ kind: "legacy" });
  });

  // FAILURE CAUGHT: a new backend's deliberate "no media" still showing the
  // deprecated URLs.
  it("media: [] → art, even with old banner URLs set", () => {
    expect(bannerSource(WITH_BANNER, { media: [] })).toEqual({ kind: "art" });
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

  it("no cover but banner URLs → legacy (what an older backend will confirm)", () => {
    expect(bannerSource(WITH_BANNER, undefined)).toEqual({ kind: "legacy" });
  });

  it("no cover, no banner URLs → art", () => {
    expect(bannerSource(NO_BANNER, undefined)).toEqual({ kind: "art" });
  });

  it("a list entry that is a video is not a cover", () => {
    expect(bannerSource({ ...NO_BANNER, media: [vid("v")] }, undefined)).toEqual({ kind: "art" });
  });
});
