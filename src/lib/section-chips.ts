/**
 * SVC-533: which sections of the service sheet get a chip.
 *
 * The sheet computes one `SectionFlags` object ("does this section render")
 * and both the section mounts and the chip row read it. Order is the body's
 * (Options · Reviews · Included · How it works · FAQ), not the ticket's list.
 */
export const SECTION_KEYS = ["options", "reviews", "included", "steps", "faq"] as const;
export type SectionKey = (typeof SECTION_KEYS)[number];
export type SectionFlags = Record<SectionKey, boolean>;

/** The chips to show, in body order; none when fewer than 2 sections render. */
export function sectionChips(flags: SectionFlags): SectionKey[] {
  const keys = SECTION_KEYS.filter((k) => flags[k]);
  return keys.length < 2 ? [] : keys;
}
