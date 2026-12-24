/**
 * SVC-545: the service-sheet banner. A gallery from the detail's media, the
 * art chain with no media, and never a grey or colour block.
 *
 * The branch choice itself is pinned in `lib/banner-source.test.ts`; the
 * video's play/pause in `GalleryVideo.test.tsx`; the hero layoutId in
 * `ServiceBanner.sharedHero.test.tsx`. This file pins what the frame draws.
 */
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render } from "@testing-library/react";
import type { Category, Media, Service } from "@/lib/mock-data";

vi.mock("framer-motion", () => ({
  motion: {
    div: ({ children, className }: { children?: ReactNode; className?: string }) => (
      <div data-banner-frame="" className={className}>
        {children}
      </div>
    ),
  },
  useReducedMotion: () => false,
}));

import { ServiceBanner } from "@/components/service/ServiceBanner";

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
  posterUrl: `https://cdn.test/${id}-poster.jpg`,
});

const L1: Category = {
  id: "l1",
  name: "Cleaning & Pest Control",
  slug: "cleaning-pest-control",
  parentId: null,
} as Category;
const L2: Category = { id: "l2", name: "Cleaning", slug: "cleaning", parentId: "l1" } as Category;
const CATEGORIES = [L1, L2];

const service = (over: Partial<Service> = {}): Service => ({
  id: "s1",
  name: "Kitchen deep cleaning",
  categoryId: "l2",
  categoryName: "Cleaning",
  description: "",
  price: 999,
  payout: 800,
  duration: "2 hrs",
  variants: [],
  media: [],
  bannerImageUrl: null,
  bannerVideoUrl: null,
  ...over,
});

const slides = (c: HTMLElement) =>
  Array.from(c.querySelectorAll<HTMLElement>("[data-gallery-slide]"));
const dots = (c: HTMLElement) => Array.from(c.querySelectorAll<HTMLElement>("[data-gallery-dot]"));
const activeDot = (c: HTMLElement) => dots(c).findIndex((d) => d.classList.contains("bg-primary"));
const scroller = (c: HTMLElement) => c.querySelector<HTMLElement>("[data-gallery-scroller]")!;

// jsdom has no layout: give the scroller a width so index ↔ scrollLeft maps.
const WIDTH = 300;
let widthSpy: PropertyDescriptor | undefined;
beforeEach(() => {
  widthSpy = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth");
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get(this: HTMLElement) {
      return this.hasAttribute("data-gallery-scroller") ? WIDTH : 0;
    },
  });
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    },
  );
});
afterEach(() => {
  if (widthSpy) Object.defineProperty(HTMLElement.prototype, "clientWidth", widthSpy);
  vi.unstubAllGlobals();
});

describe("SVC-545 no media: art, never a grey or colour block", () => {
  // FAILURE CAUGHT: state 5's tint block (or the frame's bg-muted) coming
  // back as the last rung, the "empty grey box" of audit V2.
  it("every art rung failing ends in the MediaThumb placeholder, with no colour block", () => {
    const { container } = render(
      <ServiceBanner service={service()} categories={CATEGORIES} detail={{ media: [] }} />,
    );
    // L2 art, then L1 art: fail each in turn.
    for (let i = 0; i < 2; i++) {
      const art = container.querySelector("img");
      expect(art).not.toBeNull();
      expect(art!.className).toContain("catalog-art");
      fireEvent.error(art!);
    }
    expect(container.querySelector("img")).toBeNull();
    const thumb = container.querySelector("[data-media-thumb]");
    expect(thumb).not.toBeNull();
    expect(thumb!.querySelector("svg")).not.toBeNull();
    expect(thumb!.className).toContain("bg-accent");
    const frame = container.querySelector<HTMLElement>("[data-banner-frame]")!;
    expect(frame.className).not.toContain("bg-muted");
    for (const el of Array.from(container.querySelectorAll<HTMLElement>("*"))) {
      expect(el.style.backgroundColor).toBe("");
    }
  });

  it("with art available, shows the sub-category art first", () => {
    const { container } = render(
      <ServiceBanner service={service()} categories={CATEGORIES} detail={{ media: [] }} />,
    );
    expect(container.querySelector("img")!.getAttribute("src")).toContain("cleaning.webp");
  });
});

describe("SVC-545 legacy banner URLs", () => {
  // FAILURE CAUGHT: the component ignoring the picker: the deprecated video
  // lost without uploads (R6 A9), or kept over uploaded media.
  it("plays the deprecated video until media is uploaded, then the gallery", () => {
    const old = service({ bannerVideoUrl: "https://cdn.test/old.mp4" });
    const { container, rerender } = render(
      <ServiceBanner service={old} categories={CATEGORIES} detail={{}} />,
    );
    expect(container.querySelector("video")!.getAttribute("src")).toBe("https://cdn.test/old.mp4");
    rerender(<ServiceBanner service={old} categories={CATEGORIES} detail={{ media: [] }} />);
    expect(container.querySelector("video")!.getAttribute("src")).toBe("https://cdn.test/old.mp4");
    rerender(
      <ServiceBanner service={old} categories={CATEGORIES} detail={{ media: [img("new")] }} />,
    );
    expect(container.querySelector("video")).toBeNull();
    expect(slides(container)[0].querySelector("img")!.getAttribute("src")).toBe(img("new").url);
  });
});

describe("SVC-545 gallery", () => {
  // FAILURE CAUGHT: one 404 blanking the whole gallery or collapsing a slide
  // (the swipe count and dots then lie).
  it("a failing image becomes the placeholder on its own slide; the others keep their photo", () => {
    const media = [img("a"), img("b"), img("c")];
    const { container } = render(
      <ServiceBanner service={service()} categories={CATEGORIES} detail={{ media }} />,
    );
    expect(slides(container)).toHaveLength(3);
    fireEvent.error(slides(container)[1].querySelector("img")!);
    expect(slides(container)).toHaveLength(3);
    expect(slides(container)[0].querySelector("img")!.getAttribute("src")).toBe(media[0].url);
    expect(slides(container)[1].querySelector("img")).toBeNull();
    expect(slides(container)[1].querySelector("[data-media-thumb] svg")).not.toBeNull();
    expect(slides(container)[2].querySelector("img")!.getAttribute("src")).toBe(media[2].url);
  });

  // FAILURE CAUGHT: a lone dot under a single photo, or a dot row that never
  // follows the swipe.
  it("dots only for 2+ items, and the active dot follows the scroll", () => {
    const one = render(
      <ServiceBanner service={service()} categories={CATEGORIES} detail={{ media: [img("a")] }} />,
    );
    expect(slides(one.container)).toHaveLength(1);
    expect(dots(one.container)).toHaveLength(0);
    one.unmount();

    const media = [img("a"), vid("v"), img("b"), img("c")];
    const { container } = render(
      <ServiceBanner service={service()} categories={CATEGORIES} detail={{ media }} />,
    );
    expect(slides(container)).toHaveLength(4);
    expect(dots(container)).toHaveLength(4);
    expect(activeDot(container)).toBe(0);
    for (const d of dots(container)) expect(d.className).toMatch(/h-1\.5 w-1\.5 rounded-full/);
    scroller(container).scrollLeft = 2 * WIDTH;
    fireEvent.scroll(scroller(container));
    expect(activeDot(container)).toBe(2);
    expect(dots(container).filter((d) => d.classList.contains("bg-muted"))).toHaveLength(3);
  });

  // FAILURE CAUGHT: the photo the user is looking at being swapped for a
  // video poster when the detail lands with a video sorted before the cover
  // (the list cover is the first *image*, the detail is in sort_order).
  it("keeps the list cover on screen when the detail puts a video before it", () => {
    const cover = img("cover");
    const s = service({ media: [cover] });
    const { container, rerender } = render(
      <ServiceBanner service={s} categories={CATEGORIES} detail={undefined} />,
    );
    expect(slides(container)).toHaveLength(1);
    const coverImg = slides(container)[0].querySelector("img")!;
    expect(coverImg.getAttribute("src")).toBe(cover.url);

    rerender(
      <ServiceBanner
        service={s}
        categories={CATEGORIES}
        detail={{ media: [vid("v"), cover, img("b")] }}
      />,
    );
    expect(slides(container)).toHaveLength(3);
    expect(scroller(container).scrollLeft).toBe(1 * WIDTH);
    expect(activeDot(container)).toBe(1);
    // The same <img> node: no reload, no flash.
    expect(slides(container)[1].querySelector("img")).toBe(coverImg);
  });

  it("the normal case: cover first in the detail too, slide 1 stays put", () => {
    const cover = img("cover");
    const s = service({ media: [cover] });
    const { container, rerender } = render(
      <ServiceBanner service={s} categories={CATEGORIES} detail={undefined} />,
    );
    const coverImg = slides(container)[0].querySelector("img")!;
    rerender(
      <ServiceBanner service={s} categories={CATEGORIES} detail={{ media: [cover, vid("v")] }} />,
    );
    expect(scroller(container).scrollLeft).toBe(0);
    expect(activeDot(container)).toBe(0);
    expect(slides(container)[0].querySelector("img")).toBe(coverImg);
  });

  // FAILURE CAUGHT: a related-service tap (SVC-292) landing service B on
  // service A's scroll position and slides.
  it("a service swap starts the new gallery at slide 1", () => {
    const { container, rerender } = render(
      <ServiceBanner
        service={service()}
        categories={CATEGORIES}
        detail={{ media: [img("a"), img("b"), img("c")] }}
      />,
    );
    scroller(container).scrollLeft = 2 * WIDTH;
    fireEvent.scroll(scroller(container));
    expect(activeDot(container)).toBe(2);

    rerender(
      <ServiceBanner
        service={service({ id: "s2" })}
        categories={CATEGORIES}
        detail={{ media: [img("x"), img("y")] }}
      />,
    );
    expect(slides(container)).toHaveLength(2);
    expect(scroller(container).scrollLeft).toBe(0);
    expect(activeDot(container)).toBe(0);
    expect(slides(container)[0].querySelector("img")!.getAttribute("src")).toContain("x.jpg");
  });
});
