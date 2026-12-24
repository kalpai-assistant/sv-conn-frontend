/**
 * SVC-293 / SVC-545: the banner slot at the top of the service sheet.
 *
 * Three branches, picked by `bannerSource` (lib/banner-source.ts):
 *
 *   gallery — the service's photos and videos (`GET /services/{id}` media),
 *             swipeable with CSS scroll-snap, dots for 2+ items. Images go
 *             through `MediaThumb`, videos through `GalleryVideo`.
 *   legacy  — the deprecated `bannerVideoUrl` → `bannerImageUrl` while the
 *             service has no uploaded media (R6 A9), then the art below.
 *   art     — sub-category art → L1 art → the `MediaThumb` placeholder.
 *
 * Never a grey or colour block: the frame has no background of its own, and
 * every rung draws on `bg-accent` (a token with its own dark value). The old
 * terminal state, a `categoryColor` tint block, is gone.
 *
 * A runtime error drops one rung (legacy / art), or turns one slide into the
 * placeholder (gallery) without touching the others.
 *
 * Full-width 40:17 (~2.35:1). The SVC-293 note still holds: the video sits on
 * `object-top`, so all cropping comes off the bottom of the source, where
 * generated clips carry their watermark. Images keep MediaThumb's centred
 * cover crop.
 *
 * The frame is the destination of the card → sheet shared hero (SVC-399):
 * `layoutId` sits on the frame, not on a slide, so closing after a swipe
 * morphs back from the box on screen. Dropped under reduced motion, decided
 * once per mount (SVC-545 F3): framer registers a layoutId in its shared
 * stack only at mount and removes it by the *current* id, so one changed
 * after mount leaves a stale lead that still morphs on close. Reduced motion
 * turned on mid-sheet therefore stops the video at once (read live, F2) but
 * may let one close morph play; the next open has none.
 */
import { useLayoutEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import type { LucideIcon } from "lucide-react";
import { MediaThumb } from "@/components/MediaThumb";
import { GalleryVideo } from "@/components/service/GalleryVideo";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { useT } from "@/i18n/LanguageProvider";
import { bannerSource, type BannerDetail } from "@/lib/banner-source";
import { categoryImage } from "@/lib/category-images";
import { serviceIcon } from "@/lib/media";
import type { Category, Media, Service } from "@/lib/mock-data";
import { serviceHeroLayoutId } from "@/lib/shared-hero";
import { subcategoryImage } from "@/lib/subcategory-images";

interface ServiceBannerProps {
  service: Service;
  categories: Category[] | undefined;
  /** The `useServiceDetail` data: undefined until it lands. */
  detail: BannerDetail | undefined;
}

type Rung = { kind: "video"; src: string } | { kind: "image"; src: string; art: boolean };

export function ServiceBanner({ service, categories, detail }: ServiceBannerProps) {
  const reduceMotion = usePrefersReducedMotion();
  // The live value drives the video; the hero pair takes it once, at mount,
  // and never changes while mounted (see the header: F3).
  const [heroAtMount] = useState(() => !reduceMotion);
  const layoutId = heroAtMount ? serviceHeroLayoutId(service.id) : undefined;
  const source = bannerSource(service, detail);
  const icon = serviceIcon(service);

  let body;
  if (source.kind === "gallery") {
    // Keyed by service: a related-service tap (SVC-292) starts at slide 1.
    body = (
      <Gallery key={service.id} media={source.media} icon={icon} reduceMotion={reduceMotion} />
    );
  } else {
    // L2 (the sub-category the service points at) and L1 (its parent). A
    // service filed straight under an L1 has no L2 rung.
    const l2 = categories?.find((c) => c.id === service.categoryId) ?? null;
    const l1 = l2 && l2.parentId ? (categories?.find((c) => c.id === l2.parentId) ?? null) : l2;
    const subCatImg = l2 && l2.parentId ? subcategoryImage(l2.slug) : undefined;
    const l1Img = l1 ? categoryImage(l1.slug) : undefined;

    const rungs: Rung[] = [];
    // TODO(E4 follow-up): remove once catalog_media has been on main a week
    if (source.kind === "legacy") {
      if (service.bannerVideoUrl) rungs.push({ kind: "video", src: service.bannerVideoUrl });
      if (service.bannerImageUrl)
        rungs.push({ kind: "image", src: service.bannerImageUrl, art: false });
    }
    if (subCatImg) rungs.push({ kind: "image", src: subCatImg, art: true });
    if (l1Img) rungs.push({ kind: "image", src: l1Img, art: true });

    body = (
      <Chain
        key={`${service.id}:${source.kind}`}
        rungs={rungs}
        icon={icon}
        reduceMotion={reduceMotion}
      />
    );
  }

  return (
    <motion.div layoutId={layoutId} className="relative aspect-[40/17] w-full overflow-hidden">
      {body}
    </motion.div>
  );
}

/** One picture at a time; an error drops to the next rung, the placeholder last. */
function Chain({
  rungs,
  icon,
  reduceMotion,
}: {
  rungs: Rung[];
  icon: LucideIcon;
  reduceMotion: boolean;
}) {
  const [step, setStep] = useState(0);
  const rung = rungs[step];
  const next = () => setStep((s) => s + 1);

  return (
    <div className="absolute inset-0 bg-accent">
      {!rung ? (
        <MediaThumb icon={icon} className="h-full w-full" />
      ) : rung.kind === "video" ? (
        <GalleryVideo
          key={rung.src}
          video={{ url: rung.src, posterUrl: null }}
          icon={icon}
          reduceMotion={reduceMotion}
          onError={next}
        />
      ) : (
        <img
          key={rung.src}
          src={rung.src}
          alt=""
          loading="eager"
          decoding="async"
          onError={next}
          className={`h-full w-full object-cover${rung.art ? " catalog-art" : ""}`}
        />
      )}
    </div>
  );
}

function Gallery({
  media,
  icon,
  reduceMotion,
}: {
  media: Media[];
  icon: LucideIcon;
  reduceMotion: boolean;
}) {
  const { t } = useT();
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  // The slide on screen, by id. When the detail lands it may put slides
  // before the list's cover (a video sorted first); the cover stays where the
  // user is looking instead of being pushed off to slide 2.
  const visibleId = useRef<string | undefined>(media[0]?.id);

  useLayoutEffect(() => {
    const el = scrollerRef.current;
    const index = media.findIndex((m) => m.id === visibleId.current);
    if (!el || index < 0) return;
    if (el.scrollLeft !== index * el.clientWidth) el.scrollLeft = index * el.clientWidth;
    setActive(index);
  }, [media]);

  const onScroll = () => {
    const el = scrollerRef.current;
    if (!el || !el.clientWidth) return;
    const index = Math.min(
      media.length - 1,
      Math.max(0, Math.round(el.scrollLeft / el.clientWidth)),
    );
    visibleId.current = media[index]?.id;
    setActive(index);
  };

  return (
    <div className="absolute inset-0">
      <div
        ref={scrollerRef}
        data-gallery-scroller=""
        role="region"
        aria-label={t("serviceSheet.gallery.label")}
        onScroll={onScroll}
        className="scrollbar-none flex h-full w-full snap-x snap-mandatory overflow-x-auto"
      >
        {media.map((m, i) => (
          <div
            key={m.id}
            data-gallery-slide=""
            role="group"
            aria-label={t("serviceSheet.gallery.slide", { index: i + 1, count: media.length })}
            className="h-full w-full shrink-0 snap-center snap-always"
          >
            {m.kind === "video" ? (
              <GalleryVideo video={m} icon={icon} reduceMotion={reduceMotion} />
            ) : (
              <MediaThumb
                cover={{ src: m.url, alt: m.altText, art: false }}
                icon={icon}
                className="h-full w-full"
              />
            )}
          </div>
        ))}
      </div>
      {media.length > 1 && (
        // Decorative (the swipe is the control). Overlaid on the frame's
        // bottom edge rather than under it, so the row appearing when the
        // detail lands doesn't push the sheet down.
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-center"
        >
          <div className="flex items-center gap-1.5 rounded-full bg-background/80 px-2 py-1">
            {media.map((m, i) => (
              <span
                key={m.id}
                data-gallery-dot=""
                // F1: muted-foreground holds ≥ 3:1 on the pill over any
                // backdrop (3.49 light / 3.83 dark); its luminance is close
                // to primary's, so the active dot is also wider.
                className={`h-1.5 rounded-full ${i === active ? "w-3 bg-primary" : "w-1.5 bg-muted-foreground"}`}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
