/**
 * SVC-533: the service sheet's sticky row of section chips.
 *
 * The sheet decides which sections render (one `SectionFlags` object) and
 * mounts each one under its flag; `sectionChips` turns the same object into
 * the chip list, so a chip can never point at a section that isn't there.
 *
 * Chip order follows the body (Options · Reviews · Included · How it works ·
 * FAQ), not the ticket's list, so the highlight moves left to right as the
 * body scrolls down.
 *
 * The highlight follows an IntersectionObserver rooted on the sheet body
 * (the body scrolls, not the window): the active chip is the first section,
 * in body order, inside a band just under this row. At the very bottom the
 * last chip wins, because a short last section can't reach the band. A tap
 * sets its chip at once and holds it until the smooth scroll ends
 * (`scrollend`, or 800 ms), so the highlight doesn't flicker through every
 * section the scroll passes.
 */
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { useT } from "@/i18n/LanguageProvider";
import { cn } from "@/lib/utils";
import type { SectionKey } from "@/lib/section-chips";

/** How long a tap holds its chip when the WebView never sends `scrollend`. */
const TAP_LOCK_MS = 800;
/** The row's height (a 44 px chip + py-0.5); sections carry `scroll-mt-12`. */
const ROW_PX = 48;

export function SectionChips({
  sections,
  rootRef,
  sectionRefs,
  resetKey,
}: {
  sections: SectionKey[];
  /** The scrolling sheet body. */
  rootRef: RefObject<HTMLElement | null>;
  /** Each mounted section's element, filled by the sheet. */
  sectionRefs: RefObject<Partial<Record<SectionKey, HTMLElement | null>>>;
  /** Changes when the sheet swaps to another service. */
  resetKey: string;
}) {
  const { t } = useT();
  // Literal t() calls, so the keys-used test checks each key.
  const label: Record<SectionKey, string> = {
    options: t("serviceSheet.sections.options"),
    reviews: t("serviceSheet.sections.reviews"),
    included: t("serviceSheet.sections.included"),
    steps: t("serviceSheet.sections.steps"),
    faq: t("serviceSheet.sections.faq"),
  };
  const [active, setActive] = useState<SectionKey | undefined>(sections[0]);
  const visible = useRef(new Set<SectionKey>());
  const locked = useRef(false);
  /** The last tapped chip, kept at the bottom while its section is in view. */
  const pinned = useRef<SectionKey | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** The mounted effect's "release the tap lock and re-read the view". */
  const release = useRef<() => void>(() => {});
  const sectionsKey = sections.join(",");
  const navRef = useRef<HTMLElement>(null);
  const chipRefs = useRef<Partial<Record<SectionKey, HTMLButtonElement | null>>>({});

  // Five chips are wider than a 360 px phone: keep the active one in the
  // row's view. Horizontal only (scrollIntoView would move the body too).
  useEffect(() => {
    const nav = navRef.current;
    const chip = active && chipRefs.current[active];
    if (!nav || !chip || typeof nav.scrollTo !== "function") return;
    const left = chip.offsetLeft - nav.offsetLeft;
    const right = left + chip.offsetWidth;
    if (left >= nav.scrollLeft && right <= nav.scrollLeft + nav.clientWidth) return;
    nav.scrollTo({
      left: Math.max(0, left - (nav.clientWidth - chip.offsetWidth) / 2),
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });
  }, [active]);

  const clearLock = useCallback(() => {
    locked.current = false;
    if (timer.current !== undefined) clearTimeout(timer.current);
    timer.current = undefined;
  }, []);

  useEffect(() => {
    const keys = sectionsKey ? (sectionsKey.split(",") as SectionKey[]) : [];
    setActive(keys[0]);
    clearLock();
    visible.current = new Set();
    pinned.current = undefined;
    const root = rootRef.current;
    if (!root || keys.length === 0) return clearLock;

    const recompute = () => {
      if (locked.current) return;
      const atBottom = root.scrollTop + root.clientHeight >= root.scrollHeight - 1;
      if (atBottom && root.scrollTop > 0) {
        // A chip tapped near the end lands where the body can't scroll any
        // further: keep it while its section is on screen, not FAQ.
        const tapped = pinned.current && sectionRefs.current?.[pinned.current];
        setActive(tapped && onScreen(tapped, root) ? pinned.current : keys[keys.length - 1]);
        return;
      }
      const first = keys.find((k) => visible.current.has(k));
      if (first) {
        if (first !== pinned.current) pinned.current = undefined;
        setActive(first);
      }
    };

    const onScrollEnd = () => {
      clearLock();
      recompute();
    };
    release.current = onScrollEnd;
    root.addEventListener("scroll", recompute, { passive: true });
    root.addEventListener("scrollend", onScrollEnd);

    let observer: IntersectionObserver | undefined;
    if (typeof IntersectionObserver !== "undefined") {
      const keyOf = new Map<Element, SectionKey>();
      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            const key = keyOf.get(entry.target);
            if (!key) continue;
            if (entry.isIntersecting) visible.current.add(key);
            else visible.current.delete(key);
          }
          recompute();
        },
        // A band from just under the row to 45% down the body. Its top sits
        // 2 px below the row, where a tapped section's top lands
        // (scroll-mt-12), so the section above — whose bottom touches that
        // edge — doesn't count as in view.
        { root, rootMargin: `-${ROW_PX + 2}px 0px -55% 0px`, threshold: 0 },
      );
      for (const key of keys) {
        const el = sectionRefs.current?.[key];
        if (!el) continue;
        keyOf.set(el, key);
        observer.observe(el);
      }
    }

    return () => {
      observer?.disconnect();
      root.removeEventListener("scroll", recompute);
      root.removeEventListener("scrollend", onScrollEnd);
      release.current = () => {};
      clearLock();
    };
  }, [sectionsKey, resetKey, rootRef, sectionRefs, clearLock]);

  if (sections.length === 0) return null;

  const jump = (key: SectionKey) => {
    setActive(key);
    pinned.current = key;
    clearLock();
    locked.current = true;
    // The WebView may never send scrollend (or the tap didn't scroll at all):
    // let the observer's latest view win after the fallback either way.
    timer.current = setTimeout(() => release.current(), TAP_LOCK_MS);
    const reduce = prefersReducedMotion();
    sectionRefs.current?.[key]?.scrollIntoView({
      behavior: reduce ? "auto" : "smooth",
      block: "start",
    });
  };

  return (
    <nav
      ref={navRef}
      aria-label={t("serviceSheet.sections.label")}
      className="scrollbar-none sticky top-0 z-10 flex gap-2 overflow-x-auto bg-card/95 px-4 py-0.5 backdrop-blur"
    >
      {sections.map((key) => {
        const on = key === active;
        return (
          <button
            key={key}
            ref={(el) => {
              chipRefs.current[key] = el;
            }}
            type="button"
            aria-current={on ? "true" : undefined}
            onClick={() => jump(key)}
            className="group flex h-11 shrink-0 items-center rounded-full focus-visible:outline-none"
          >
            <span
              className={cn(
                "flex h-8 items-center whitespace-nowrap rounded-full px-3 text-sm font-medium transition-colors motion-reduce:transition-none group-focus-visible:ring-2 group-focus-visible:ring-primary group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-card",
                on ? "bg-primary text-primary-foreground" : "bg-muted text-foreground",
              )}
            >
              {label[key]}
            </span>
          </button>
        );
      })}
    </nav>
  );
}

/** Whether any of `el` shows inside the scrolling `root`. */
function onScreen(el: HTMLElement, root: HTMLElement): boolean {
  const r = el.getBoundingClientRect();
  const view = root.getBoundingClientRect();
  return r.bottom > view.top && r.top < view.bottom;
}

/** Read at use time, so a settings change applies on the next scroll. */
function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia === "function" &&
    !!window.matchMedia("(prefers-reduced-motion: reduce)")?.matches
  );
}
