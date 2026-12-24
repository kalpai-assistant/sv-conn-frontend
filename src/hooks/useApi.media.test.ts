/** SVC-544: `media` through the category and service adapters. */
import { describe, expect, it } from "vitest";
import { mapCategory, mapService } from "./useApi";

type ApiCategory = Parameters<typeof mapCategory>[0];
type ApiService = Parameters<typeof mapService>[0];

const API_PHOTO = {
  id: "m1",
  kind: "image",
  url: "https://cdn.test/sp.webp",
  poster_url: null,
  alt_text: "Fan on a ceiling",
  width: 800,
  height: 600,
};

// No `media` key at all: what beta and production send until SVC-542 ships.
const L1 = {
  id: "l1",
  name: "Cleaning & Pest Control",
  slug: "cleaning-pest-control",
  icon_url: null,
  icon_key: null,
  description: null,
  sort_order: 1,
  parent_id: null,
} as unknown as ApiCategory;

const L2 = {
  ...L1,
  id: "l2",
  name: "Plumber",
  slug: "plumber",
  parent_id: "l1",
  icon_key: "wrench",
} as unknown as ApiCategory;

const SERVICE = {
  id: "s1",
  name: "Basin installation",
  category_id: "l2",
  description: null,
  base_price: 499,
  duration_minutes: 60,
  variants: [],
} as unknown as ApiService;

describe("media in the adapters", () => {
  // FAILURE CAUGHT: an older backend (no `media` key) leaving `media`
  // undefined, so a later `media[0]` / `.find` throws on beta.
  it("a missing media field maps to []", () => {
    expect(mapCategory(L1).media).toEqual([]);
    expect(mapService(SERVICE, [mapCategory(L1), mapCategory(L2)]).media).toEqual([]);
  });

  // FAILURE CAUGHT: snake_case fields dropped in the mapping (alt text or
  // poster lost), so the card shows the photo without its description.
  it("maps each media row to camelCase", () => {
    expect(mapCategory({ ...L1, media: [API_PHOTO] } as unknown as ApiCategory).media).toEqual([
      {
        id: "m1",
        kind: "image",
        url: "https://cdn.test/sp.webp",
        posterUrl: null,
        altText: "Fan on a ceiling",
        width: 800,
        height: 600,
      },
    ]);
  });

  // FAILURE CAUGHT: the cover not resolved at map time, so every card and
  // rail tile (and the sheet's related rails, which reuse these services)
  // falls to the placeholder even with a photo uploaded.
  it("resolves the cover and the placeholder's category from the cached categories", () => {
    const cats = [mapCategory(L1), mapCategory(L2)];
    const withPhoto = mapService({ ...SERVICE, media: [API_PHOTO] } as unknown as ApiService, cats);
    expect(withPhoto.cover).toEqual({
      src: "https://cdn.test/sp.webp",
      alt: "Fan on a ceiling",
      art: false,
    });

    const plain = mapService(SERVICE, cats);
    expect(plain.cover).toEqual({
      src: "/images/subcategories/plumber.webp",
      alt: null,
      art: true,
    });
    expect(plain.categorySlug).toBe("plumber");
    expect(plain.categoryIconKey).toBe("wrench");
  });
});
