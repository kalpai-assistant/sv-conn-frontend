/**
 * SVC-399 — the service-hero shared-element pair.
 *
 * We pin ONE thing here: ServiceBanner emits the `service-hero-${id}`
 * `layoutId` the sources on ServiceCard / ServiceCardCompact listen for,
 * and drops it under `prefers-reduced-motion: reduce`. The visual spring
 * is framer-motion's; the pair contract is ours.
 *
 * Framer-motion is Proxy-mocked so `layoutId` lands on the DOM as a
 * data attribute we can assert on — the stock `vi.mock("framer-motion",
 * () => ({ motion: { div: ... } }))` shape used elsewhere strips the
 * prop before it reaches the node, which is what the ticket cannot
 * tolerate: a dropped layoutId is exactly the bug it would prevent.
 */
import type { ReactElement, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import type { Media, Service } from "@/lib/mock-data";

// SVC-415: the card's price label reads these; no QueryClient in this test.
// SVC-419's tile-tap event has its own suite (useTileComingSoonTap.test.tsx).
vi.mock("@/hooks/useTileComingSoonTap", () => ({ useTileComingSoonTap: () => () => {} }));
// SVC-484's Notify me has its own suite (NotifyMeButton.test.tsx). Its
// imports (push, install sheet, i18n) cost about a second here, against this
// file's 5 s budget.
vi.mock("@/components/NotifyMeButton", () => ({ NotifyMeButton: () => null }));
vi.mock("@/hooks/useTilePoint", () => ({ useTilePoint: () => null }));
vi.mock("@/hooks/useApi", async (orig) => ({
  ...(await orig<typeof import("@/hooks/useApi")>()),
  useFromPrices: () => ({ data: undefined }),
}));

const useReducedMotionMock = vi.fn<() => boolean | null>(() => false);

vi.mock("framer-motion", async () => {
  const React = await import("react");
  type MotionProps = React.HTMLAttributes<HTMLElement> & {
    children?: ReactNode;
    layoutId?: string;
    initial?: unknown;
    animate?: unknown;
    exit?: unknown;
    variants?: unknown;
    transition?: unknown;
    layout?: unknown;
  };
  return {
    motion: new Proxy(
      {},
      {
        get:
          (_t, tag: string) =>
          ({
            children,
            layoutId,
            initial: _initial,
            animate: _animate,
            exit: _exit,
            variants: _variants,
            transition: _transition,
            layout: _layout,
            ...rest
          }: MotionProps) =>
            React.createElement(
              tag,
              {
                ...rest,
                "data-layout-id": layoutId,
              },
              children,
            ),
      },
    ),
    // The cards (SVC-544, out of scope) still read framer's hook.
    useReducedMotion: () => useReducedMotionMock(),
  };
});
// ServiceBanner reads reduced motion live (SVC-545 F2), not through framer's
// read-once useReducedMotion: one mock drives both, so every case keeps its
// meaning.
vi.mock("@/hooks/usePrefersReducedMotion", () => ({
  usePrefersReducedMotion: () => !!useReducedMotionMock(),
}));

const SERVICE: Service = {
  id: "s42",
  name: "Deep clean",
  categoryId: "c1",
  categoryName: "Cleaning",
  description: "",
  price: 999,
  payout: 800,
  duration: "2 hrs",
  variants: [],
};

beforeEach(() => {
  useReducedMotionMock.mockReturnValue(false);
});

// Keeps the test file side-effect-free until each spec runs — the two
// `motion.div` children of a card variant need the component imports
// deferred past the top-level mock.
// SVC-545: a four-slide gallery, so the pair is pinned where it now matters:
// on the frame, not on whichever slide is first.
const GALLERY: Media[] = ["a", "b", "c", "d"].map((id) => ({
  id,
  kind: "image",
  url: `https://cdn.test/${id}.jpg`,
  posterUrl: null,
  altText: null,
  width: null,
  height: null,
}));

async function renderBanner(): Promise<ReactElement> {
  const { ServiceBanner } = await import("./ServiceBanner");
  return <ServiceBanner service={SERVICE} categories={[]} detail={{ media: GALLERY }} />;
}

async function renderCard(): Promise<ReactElement> {
  const { ServiceCard } = await import("@/components/ServiceCard");
  return <ServiceCard service={SERVICE} />;
}

async function renderCompact(): Promise<ReactElement> {
  const { ServiceCardCompact } = await import("@/components/home/ServiceCardCompact");
  return <ServiceCardCompact service={SERVICE} />;
}

describe("SVC-399 shared-hero pair", () => {
  it("ServiceBanner carries the service-scoped layoutId when motion is enabled", async () => {
    const { container } = render(await renderBanner());
    const banner = container.firstElementChild as HTMLElement | null;
    expect(banner).not.toBeNull();
    expect(banner!.getAttribute("data-layout-id")).toBe("service-hero-s42");
    // SVC-545 (Q3): exactly one element pairs, and it's the frame that holds
    // every slide. A slide-1 layoutId would morph the close from slide 1's
    // off-screen box once the user had swiped on.
    expect(container.querySelectorAll("[data-layout-id]")).toHaveLength(1);
    expect(banner!.querySelectorAll("[data-gallery-slide]")).toHaveLength(4);
  });

  it("drops the layoutId under prefers-reduced-motion so the sheet opens without a shared morph", async () => {
    useReducedMotionMock.mockReturnValue(true);
    const { container } = render(await renderBanner());
    const banner = container.firstElementChild as HTMLElement | null;
    expect(banner).not.toBeNull();
    // Attribute present but set to no value: our Proxy mock forwards the
    // undefined `layoutId` as a null attribute, which React renders as absent.
    expect(banner!.hasAttribute("data-layout-id")).toBe(false);
    expect(container.querySelectorAll("[data-layout-id]")).toHaveLength(0);
  });

  it("ServiceCard's avatar tile mirrors the banner's layoutId so framer-motion pairs them", async () => {
    vi.resetModules();
    useReducedMotionMock.mockReturnValue(false);
    vi.doMock("@/lib/service-sheet-context", () => ({
      useServiceSheet: () => ({ openService: vi.fn(), closeService: vi.fn(), openServiceId: null }),
    }));
    vi.doMock("@/components/service/QuickAddButton", () => ({ QuickAddButton: () => null }));
    const { container } = render(await renderCard());
    const tile = container.querySelector<HTMLElement>("[data-layout-id]");
    expect(tile).not.toBeNull();
    expect(tile!.getAttribute("data-layout-id")).toBe("service-hero-s42");
  });

  it("ServiceCardCompact's image tile mirrors the banner's layoutId", async () => {
    vi.resetModules();
    useReducedMotionMock.mockReturnValue(false);
    vi.doMock("@/lib/service-sheet-context", () => ({
      useServiceSheet: () => ({ openService: vi.fn(), closeService: vi.fn(), openServiceId: null }),
    }));
    vi.doMock("@/components/service/QuickAddButton", () => ({ QuickAddButton: () => null }));
    const { container } = render(await renderCompact());
    const tile = container.querySelector<HTMLElement>("[data-layout-id]");
    expect(tile).not.toBeNull();
    expect(tile!.getAttribute("data-layout-id")).toBe("service-hero-s42");
  });
});
