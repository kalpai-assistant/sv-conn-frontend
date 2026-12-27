/**
 * SVC-545: a video slide of the service-sheet gallery.
 *
 * It plays (muted) only while at least 60 % of it is on screen, pauses
 * otherwise, never autoplays under reduced motion, and falls back to the
 * poster + a play button when the WebView refuses to play. jsdom has no
 * IntersectionObserver and no media playback, so both are faked here: the
 * observer by hand (as ServiceSheet.test does for the chips), play/pause as
 * spies on the prototype.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Sparkles } from "lucide-react";
import type { Media } from "@/lib/mock-data";
import { GalleryVideo } from "@/components/service/GalleryVideo";

const VIDEO: Media = {
  id: "v1",
  kind: "video",
  url: "https://cdn.test/v1.mp4",
  posterUrl: "https://cdn.test/v1.jpg",
  altText: null,
  width: 960,
  height: 408,
};

type FakeObserver = {
  cb: IntersectionObserverCallback;
  options?: IntersectionObserverInit;
  targets: Element[];
  disconnected: boolean;
};
let observers: FakeObserver[] = [];
const last = () => observers[observers.length - 1];
const show = (ratio: number) =>
  act(() => {
    const o = last();
    o.cb(
      [
        {
          target: o.targets[0],
          isIntersecting: ratio > 0,
          intersectionRatio: ratio,
        } as IntersectionObserverEntry,
      ],
      {} as IntersectionObserver,
    );
  });

let play: ReturnType<typeof vi.fn>;
let pause: ReturnType<typeof vi.fn>;
let mutedAtPlay: boolean[];

beforeEach(() => {
  observers = [];
  mutedAtPlay = [];
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      rec: FakeObserver;
      constructor(cb: IntersectionObserverCallback, options?: IntersectionObserverInit) {
        this.rec = { cb, options, targets: [], disconnected: false };
        observers.push(this.rec);
      }
      observe(el: Element) {
        this.rec.targets.push(el);
      }
      unobserve() {}
      disconnect() {
        this.rec.disconnected = true;
      }
      takeRecords() {
        return [];
      }
    },
  );
  play = vi.fn(function (this: HTMLVideoElement) {
    mutedAtPlay.push(this.muted);
    return Promise.resolve();
  });
  pause = vi.fn();
  vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(
    play as unknown as () => Promise<void>,
  );
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(pause as unknown as () => void);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const playButton = () => screen.queryByRole("button", { name: "Play video" });

describe("SVC-545 GalleryVideo, motion allowed", () => {
  // FAILURE CAUGHT: every video in the gallery playing at once, or one
  // playing while it's swiped half off screen.
  it("plays at ≥ 60 % visible and pauses below, observing with a 0.6 threshold", async () => {
    const { container } = render(
      <GalleryVideo video={VIDEO} icon={Sparkles} reduceMotion={false} />,
    );
    expect(last().options?.threshold).toEqual(expect.arrayContaining([0.6]));
    expect(last().targets[0]).toBe(container.querySelector("video"));

    show(0.59);
    expect(play).not.toHaveBeenCalled();
    show(0.6);
    expect(play).toHaveBeenCalledTimes(1);
    show(0.3);
    expect(pause).toHaveBeenCalled();
  });

  // FAILURE CAUGHT: React not reflecting `muted` as an attribute, so the
  // WebView's autoplay policy refuses (or plays sound).
  it("sets the element muted before play(), and never carries autoplay", () => {
    const { container } = render(
      <GalleryVideo video={VIDEO} icon={Sparkles} reduceMotion={false} />,
    );
    const video = container.querySelector("video")!;
    expect(video.hasAttribute("autoplay")).toBe(false);
    expect(video.getAttribute("poster")).toBe(VIDEO.posterUrl);
    expect(video.loop).toBe(true);
    show(0.9);
    expect(mutedAtPlay).toEqual([true]);
  });

  // FAILURE CAUGHT: relying on the prop / the mount-time flag. If the element
  // isn't muted by the time play() runs (React didn't reflect it, or
  // something cleared it), the WebView refuses or plays sound.
  it("re-mutes the element on every play(), even if it was cleared", () => {
    const { container } = render(
      <GalleryVideo video={VIDEO} icon={Sparkles} reduceMotion={false} />,
    );
    const video = container.querySelector("video")!;
    video.muted = false;
    show(0.9);
    expect(mutedAtPlay).toEqual([true]);
  });

  // FAILURE CAUGHT: a video that keeps decoding after the sheet closes or the
  // sheet swaps service.
  it("pauses and disconnects on unmount", () => {
    const { unmount } = render(<GalleryVideo video={VIDEO} icon={Sparkles} reduceMotion={false} />);
    show(1);
    pause.mockClear();
    const o = last();
    unmount();
    expect(pause).toHaveBeenCalled();
    expect(o.disconnected).toBe(true);
  });

  // FAILURE CAUGHT: a refused play() leaving a frozen first frame with no way
  // to start it, or an unhandled rejection.
  it("a refused play() shows the poster's play button; tapping it retries", async () => {
    play.mockImplementationOnce(() =>
      Promise.reject(new DOMException("blocked", "NotAllowedError")),
    );
    render(<GalleryVideo video={VIDEO} icon={Sparkles} reduceMotion={false} />);
    expect(playButton()).toBeNull();
    show(1);
    await act(async () => {});
    expect(playButton()).not.toBeNull();
    fireEvent.click(playButton()!);
    expect(play).toHaveBeenCalledTimes(2);
    await act(async () => {});
    expect(playButton()).toBeNull();
  });

  // FAILURE CAUGHT: a 404 video leaving a broken player on its slide.
  it("a failing video becomes the placeholder", () => {
    const { container } = render(
      <GalleryVideo video={VIDEO} icon={Sparkles} reduceMotion={false} />,
    );
    fireEvent.error(container.querySelector("video")!);
    expect(container.querySelector("video")).toBeNull();
    expect(container.querySelector("[data-media-thumb] svg")).not.toBeNull();
  });
});

describe("SVC-545 GalleryVideo, reduced motion", () => {
  // FAILURE CAUGHT: autoplay for a user who asked the OS for reduced motion.
  it("never plays on visibility; a 44×44 labelled button plays it on tap", () => {
    render(<GalleryVideo video={VIDEO} icon={Sparkles} reduceMotion />);
    const button = playButton();
    expect(button).not.toBeNull();
    expect(button!.className).toContain("size-11");
    show(1);
    expect(play).not.toHaveBeenCalled();

    fireEvent.click(button!);
    expect(play).toHaveBeenCalledTimes(1);
    expect(mutedAtPlay).toEqual([true]);
    expect(playButton()).toBeNull();

    // Swiped away: paused, and the button returns; coming back doesn't resume.
    show(0.2);
    expect(pause).toHaveBeenCalled();
    expect(playButton()).not.toBeNull();
    show(1);
    expect(play).toHaveBeenCalledTimes(1);
  });

  // FAILURE CAUGHT (device pass F2): reduced motion turned ON while the video
  // plays pauses it but leaves no play button, so the user can't start it;
  // or turned OFF again, the video never resumes on its own.
  it("switching reduced motion mid-play: ON pauses and shows the button, OFF plays again", async () => {
    const { rerender } = render(
      <GalleryVideo video={VIDEO} icon={Sparkles} reduceMotion={false} />,
    );
    show(1);
    await act(async () => {});
    expect(play).toHaveBeenCalledTimes(1);
    expect(playButton()).toBeNull();

    pause.mockClear();
    rerender(<GalleryVideo video={VIDEO} icon={Sparkles} reduceMotion />);
    expect(pause).toHaveBeenCalled();
    show(1); // the new observer's first report: still in view
    expect(play).toHaveBeenCalledTimes(1);
    expect(playButton()).not.toBeNull();

    rerender(<GalleryVideo video={VIDEO} icon={Sparkles} reduceMotion={false} />);
    show(1);
    await act(async () => {});
    expect(play).toHaveBeenCalledTimes(2);
    expect(mutedAtPlay).toEqual([true, true]);
    expect(playButton()).toBeNull();
  });
});

// Device pass F1: a video without a poster, waiting behind the play button,
// showed Android WebView's own grey play picture.
describe("SVC-560 GalleryVideo, no poster and a fallback (the old banner video)", () => {
  const OLD = { url: "https://cdn.test/old.mp4", posterUrl: null };
  const old = (reduceMotion: boolean, video: { url: string; posterUrl: string | null } = OLD) => (
    <GalleryVideo
      video={video}
      icon={Sparkles}
      reduceMotion={reduceMotion}
      fallback={<div data-testid="art" />}
    />
  );
  const art = () => screen.queryByTestId("art");

  // FAILURE CAUGHT: the grey picture behind the button; the art covering the
  // button; or the art replacing the <video>, which then can't play on tap.
  it("reduced motion: the art behind the button, over a mounted video; a tap uncovers it", async () => {
    const { container } = render(old(true));
    const video = container.querySelector("video");
    show(1);
    expect(video).not.toBeNull();
    expect(art()).not.toBeNull();
    // Paint order: the video, then the art, then the button.
    const FOLLOWING = Node.DOCUMENT_POSITION_FOLLOWING;
    expect(video!.compareDocumentPosition(art()!) & FOLLOWING).toBeTruthy();
    expect(art()!.compareDocumentPosition(playButton()!) & FOLLOWING).toBeTruthy();

    fireEvent.click(playButton()!);
    await act(async () => {});
    expect(play).toHaveBeenCalledTimes(1);
    expect(art()).toBeNull();
    expect(container.querySelector("video")).toBe(video);
  });

  // FAILURE CAUGHT: the art tied to reduced motion instead of the button, so
  // a refused autoplay (power saving) still shows the grey picture.
  it("a refused play() without reduced motion: the same art and button", async () => {
    play.mockImplementationOnce(() => Promise.reject(new Error("NotAllowedError")));
    const { container } = render(old(false));
    show(1);
    await act(async () => {});
    expect(art()).not.toBeNull();
    expect(playButton()).not.toBeNull();
    expect(container.querySelector("video")).not.toBeNull();
  });

  // FAILURE CAUGHT: art hiding a video that plays on its own.
  it("normal autoplay: no art over the video", async () => {
    render(old(false));
    expect(art()).toBeNull();
    show(1);
    await act(async () => {});
    expect(play).toHaveBeenCalledTimes(1);
    expect(art()).toBeNull();
  });

  // FAILURE CAUGHT: the art covering a real poster.
  it("a video with a poster keeps its poster, with no art", () => {
    const { container } = render(old(true, VIDEO));
    expect(playButton()).not.toBeNull();
    expect(art()).toBeNull();
    expect(container.querySelector("video")!.getAttribute("poster")).toBe(VIDEO.posterUrl);
  });

  // FAILURE CAUGHT: no poster at all, so WebView draws its grey picture
  // between the tap and the first frame.
  it("without a poster, the video gets a blank inline one", () => {
    const { container } = render(old(false));
    expect(container.querySelector("video")!.getAttribute("poster")).toMatch(/^data:image\/gif/);
  });

  // FAILURE CAUGHT: the art remounting when the video behind it fails (its
  // picture reloads, and one that had failed is tried again).
  it("the video fails behind the art: the same art node, no button", () => {
    const { container } = render(old(true));
    const before = art();
    fireEvent.error(container.querySelector("video")!);
    expect(container.querySelector("video")).toBeNull();
    expect(before).not.toBeNull();
    expect(art()).toBe(before);
    expect(playButton()).toBeNull();
  });
});
