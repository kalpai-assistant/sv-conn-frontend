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
import { act, fireEvent, render } from "@testing-library/react";
import type { Category, Media, Service } from "@/lib/mock-data";

// The frame's layoutId surfaces as data-layout-id. Reduced motion comes from
// the real usePrefersReducedMotion: false without matchMedia (jsdom), and the
// F2 test below stubs a matchMedia it can flip.
vi.mock("framer-motion", () => ({
  motion: {
    div: ({
      children,
      className,
      layoutId,
    }: {
      children?: ReactNode;
      className?: string;
      layoutId?: string;
    }) => (
      <div data-banner-frame="" data-layout-id={layoutId} className={className}>
        {children}
      </div>
    ),
  },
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
    scroller(container).scrollLeft = 2 * WIDTH;
    fireEvent.scroll(scroller(container));
    expect(activeDot(container)).toBe(2);
  });

  // FAILURE CAUGHT (device pass F1): inactive dots in bg-muted, measured at
  // 1.16:1 (dark) / 1.43:1 (light) on the pill, i.e. invisible; or an active
  // dot told apart from the rest by hue alone (primary vs muted-foreground is
  // ~1.1:1 in luminance), so it needs the wider shape too.
  it("inactive dots use muted-foreground; the active one is primary and wider", () => {
    const media = [img("a"), vid("v"), img("b"), img("c")];
    const { container } = render(
      <ServiceBanner service={service()} categories={CATEGORIES} detail={{ media }} />,
    );
    const check = (active: number) =>
      dots(container).forEach((d, i) => {
        const cls = d.className.split(/\s+/);
        expect(cls).toContain("h-1.5");
        expect(cls).toContain("rounded-full");
        expect(cls).not.toContain("bg-muted");
        if (i === active) {
          expect(cls).toEqual(expect.arrayContaining(["bg-primary", "w-3"]));
          expect(cls).not.toContain("w-1.5");
        } else {
          expect(cls).toEqual(expect.arrayContaining(["bg-muted-foreground", "w-1.5"]));
          expect(cls).not.toContain("bg-primary");
        }
      });
    check(0);
    scroller(container).scrollLeft = 3 * WIDTH;
    fireEvent.scroll(scroller(container));
    check(3);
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

describe("SVC-545 F2/F3: reduced motion changing while the sheet is open", () => {
  // The play/pause spies sit on HTMLMediaElement.prototype: restore them so
  // one case's calls don't count in the next.
  afterEach(() => {
    vi.restoreAllMocks();
  });
  /** A matchMedia the test can flip, an observer that reports the video in view, play/pause spies. */
  function setup(initialReduce: boolean) {
    let reduce = initialReduce;
    const listeners = new Set<() => void>();
    vi.stubGlobal(
      "matchMedia",
      vi.fn((query: string) => ({
        get matches() {
          return query.includes("prefers-reduced-motion: reduce") && reduce;
        },
        media: query,
        addEventListener: (_: string, l: () => void) => listeners.add(l),
        removeEventListener: (_: string, l: () => void) => listeners.delete(l),
      })),
    );
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(private cb: IntersectionObserverCallback) {}
        observe(el: Element) {
          this.cb(
            [
              {
                target: el,
                isIntersecting: true,
                intersectionRatio: 1,
              } as IntersectionObserverEntry,
            ],
            this as unknown as IntersectionObserver,
          );
        }
        unobserve() {}
        disconnect() {}
        takeRecords() {
          return [];
        }
      },
    );
    const play = vi
      .spyOn(HTMLMediaElement.prototype, "play")
      .mockImplementation(() => Promise.resolve());
    const pause = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
    const flip = (next: boolean) => {
      reduce = next;
      act(() => listeners.forEach((l) => l()));
    };
    return { play, pause, flip };
  }
  const renderBanner = () =>
    render(
      <ServiceBanner service={service()} categories={CATEGORIES} detail={{ media: [vid("v")] }} />,
    );
  const frame = (c: HTMLElement) => c.querySelector<HTMLElement>("[data-banner-frame]")!;

  // FAILURE CAUGHT (device pass F2): the banner reading reduced motion once
  // at mount, so turning it ON mid-sheet keeps autoplaying the video; or
  // turning it OFF again never resumes it.
  // FAILURE CAUGHT (device pass F3): the hero layoutId following the live
  // value. framer registers a layoutId in its shared stack only at mount and
  // removes it by the current id, so one dropped mid-sheet leaves a stale
  // lead that still morphs on close: the id must stay fixed for the mount.
  it("ON mid-sheet: the video pauses behind a play button, the layoutId stays as mounted; OFF plays again", async () => {
    const { play, pause, flip } = setup(false);
    const { container, getByRole, queryByRole } = renderBanner();
    expect(frame(container).getAttribute("data-layout-id")).toBe("service-hero-s1");
    expect(play).toHaveBeenCalledTimes(1);

    pause.mockClear();
    flip(true);
    expect(pause).toHaveBeenCalled();
    expect(getByRole("button", { name: "Play video" })).not.toBeNull();
    expect(play).toHaveBeenCalledTimes(1);
    expect(frame(container).getAttribute("data-layout-id")).toBe("service-hero-s1");

    flip(false);
    await act(async () => {});
    expect(play).toHaveBeenCalledTimes(2);
    expect(queryByRole("button", { name: "Play video" })).toBeNull();
    expect(frame(container).getAttribute("data-layout-id")).toBe("service-hero-s1");
  });

  // FAILURE CAUGHT: a sheet opened with reduced motion already on still
  // pairing the hero (a shared morph for a user who asked for none), or the
  // id appearing later when the setting is turned off mid-sheet (same stale-
  // stack hazard as above, in the other direction).
  it("a mount that starts ON has no layoutId, and doesn't gain one when it turns OFF", () => {
    const { play, flip } = setup(true);
    const { container, getByRole } = renderBanner();
    expect(frame(container).hasAttribute("data-layout-id")).toBe(false);
    expect(play).not.toHaveBeenCalled();
    expect(getByRole("button", { name: "Play video" })).not.toBeNull();

    flip(false);
    expect(frame(container).hasAttribute("data-layout-id")).toBe(false);
  });
});
