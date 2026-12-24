/**
 * SVC-544: which picture a service card or category tile shows.
 *
 * The ladder is: the service's own photo, its sub-category's photo, the
 * sub-category's bundled art, its L1's photo, the L1's bundled art, then
 * nothing (the card draws the icon placeholder). `art` marks the bundled art,
 * the only pictures that get the `.catalog-art` blend.
 */
import { describe, expect, it } from "vitest";
import { categoryCover, coverImage, serviceIcon } from "@/lib/media";
import type { Category, Media } from "@/lib/mock-data";

const photo = (id: string, altText: string | null = null): Media => ({
  id,
  kind: "image",
  url: `https://cdn.test/${id}.webp`,
  posterUrl: null,
  altText,
  width: 800,
  height: 800,
});

const video = (id: string): Media => ({
  id,
  kind: "video",
  url: `https://cdn.test/${id}.mp4`,
  posterUrl: `https://cdn.test/${id}-poster.webp`,
  altText: null,
  width: 1280,
  height: 720,
});

const cat = (id: string, slug: string, parentId: string | null, media?: Media[]): Category => ({
  id,
  name: slug,
  slug,
  sortOrder: 0,
  parentId,
  iconKey: null,
  media,
});

// "cleaning-pest-control" has bundled L1 art, "cleaning" bundled L2 art;
// the zz- slugs have none.
const L1_ART = "/images/categories/cleaning-pest-control.webp";
const L2_ART = "/images/subcategories/cleaning.webp";

describe("coverImage ladder", () => {
  // FAILURE CAUGHT: bundled art hiding a photo the admin uploaded for the
  // service itself (the ladder walked in the wrong order).
  it("the service's own photo beats every category picture", () => {
    const cats = [
      cat("l1", "cleaning-pest-control", null, [photo("l1p")]),
      cat("l2", "cleaning", "l1", [photo("l2p")]),
    ];
    expect(
      coverImage({ categoryId: "l2", media: [photo("sp", "Fan on a ceiling")] }, cats),
    ).toEqual({
      src: "https://cdn.test/sp.webp",
      alt: "Fan on a ceiling",
      art: false,
    });
  });

  // FAILURE CAUGHT: a video's mp4 URL used as an <img src> (a broken thumb)
  // when a detail-shaped payload leads with a video.
  it("skips a video and takes the first image", () => {
    const cats = [cat("l1", "zz-l1", null)];
    expect(coverImage({ categoryId: "l1", media: [video("v"), photo("sp")] }, cats)?.src).toBe(
      "https://cdn.test/sp.webp",
    );
    expect(coverImage({ categoryId: "l1", media: [video("v")] }, cats)).toBeUndefined();
  });

  // FAILURE CAUGHT: a rung skipped or two rungs swapped. Each case removes the
  // rung above, so the next one down must win.
  it.each([
    {
      rung: "sub-category photo",
      cats: [
        cat("l1", "cleaning-pest-control", null, [photo("l1p")]),
        cat("l2", "cleaning", "l1", [photo("l2p")]),
      ],
      want: { src: "https://cdn.test/l2p.webp", alt: null, art: false },
    },
    {
      rung: "sub-category art",
      cats: [
        cat("l1", "cleaning-pest-control", null, [photo("l1p")]),
        cat("l2", "cleaning", "l1", []),
      ],
      want: { src: L2_ART, alt: null, art: true },
    },
    {
      rung: "L1 photo",
      cats: [
        cat("l1", "cleaning-pest-control", null, [photo("l1p")]),
        cat("l2", "zz-l2", "l1", []),
      ],
      want: { src: "https://cdn.test/l1p.webp", alt: null, art: false },
    },
    {
      rung: "L1 art",
      cats: [cat("l1", "cleaning-pest-control", null, []), cat("l2", "zz-l2", "l1", [])],
      want: { src: L1_ART, alt: null, art: true },
    },
  ])("falls to the $rung", ({ cats, want }) => {
    expect(coverImage({ categoryId: "l2", media: [] }, cats)).toEqual(want);
  });

  // FAILURE CAUGHT: a service filed directly under an L1 being looked up as
  // if its category were a sub-category (sub-category art for an L1 slug).
  it("a service directly under an L1 goes L1 photo, then L1 art", () => {
    expect(
      coverImage({ categoryId: "l1", media: [] }, [
        cat("l1", "cleaning-pest-control", null, [photo("l1p")]),
      ])?.src,
    ).toBe("https://cdn.test/l1p.webp");
    expect(
      coverImage({ categoryId: "l1", media: [] }, [cat("l1", "cleaning-pest-control", null)]),
    ).toEqual({
      src: L1_ART,
      alt: null,
      art: true,
    });
  });

  // FAILURE CAUGHT: nothing to show crashing, or returning an empty src
  // (a broken <img>), instead of undefined so the card draws the placeholder.
  it("no picture anywhere, or an unknown category, is undefined", () => {
    expect(
      coverImage({ categoryId: "l2", media: [] }, [
        cat("l1", "zz-l1", null),
        cat("l2", "zz-l2", "l1"),
      ]),
    ).toBeUndefined();
    expect(coverImage({ categoryId: "gone", media: [] }, [])).toBeUndefined();
  });

  // FAILURE CAUGHT: `media[0]` throwing on beta and production today, whose
  // backend sends no `media` field at all (SVC-542 is only on the E4 branch).
  it("a missing media field reads as empty, on the service and the categories", () => {
    const cats = [cat("l1", "cleaning-pest-control", null), cat("l2", "cleaning", "l1")];
    expect(coverImage({ categoryId: "l2" }, cats)).toEqual({ src: L2_ART, alt: null, art: true });
  });
});

describe("categoryCover", () => {
  // FAILURE CAUGHT: an uploaded category photo ignored in favour of the art,
  // or a sub-category tile losing its art because only the L1 map is read.
  it("goes photo, then L1 art, then sub-category art, then nothing", () => {
    expect(
      categoryCover(cat("l1", "cleaning-pest-control", null, [video("v"), photo("l1p")])),
    ).toEqual({
      src: "https://cdn.test/l1p.webp",
      alt: null,
      art: false,
    });
    expect(categoryCover(cat("l1", "cleaning-pest-control", null, []))).toEqual({
      src: L1_ART,
      alt: null,
      art: true,
    });
    expect(categoryCover(cat("l2", "cleaning", "l1"))).toEqual({
      src: L2_ART,
      alt: null,
      art: true,
    });
    expect(categoryCover(cat("l2", "zz-l2", "l1"))).toBeUndefined();
  });
});

describe("serviceIcon", () => {
  // FAILURE CAUGHT: a service with no icon and no known category getting no
  // icon at all, which is where the letter fallback used to come from.
  it("always returns an icon: the service's, the category's, then the fallback", () => {
    expect(serviceIcon({ iconKey: "drill", categorySlug: "plumber" }).displayName).toBe("Drill");
    expect(serviceIcon({ iconKey: null, categorySlug: "plumber" }).displayName).toBe("Wrench");
    expect(
      serviceIcon({ iconKey: null, categorySlug: "zz-l2", categoryIconKey: "fan" }).displayName,
    ).toBe("Fan");
    expect(serviceIcon({})).toBeDefined();
  });
});
