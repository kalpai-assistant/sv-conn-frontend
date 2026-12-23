/**
 * SVC-533: which chips the service sheet's section row shows.
 */
import { describe, expect, it } from "vitest";
import { sectionChips, type SectionFlags } from "@/lib/section-chips";

const none: SectionFlags = {
  options: false,
  reviews: false,
  included: false,
  steps: false,
  faq: false,
};

describe("sectionChips", () => {
  // FAILURE CAUGHT: a row with one lone chip — the ticket hides the row under
  // two sections. Today FAQ + Reviews always render, so only this helper
  // reaches the case; SVC-548 makes it real when the placeholder reviews go.
  it("shows no row for zero or one section", () => {
    expect(sectionChips(none)).toEqual([]);
    expect(sectionChips({ ...none, faq: true })).toEqual([]);
  });

  // FAILURE CAUGHT: chips in the ticket's list order instead of the body's,
  // so the highlight jumps right-to-left while the body scrolls down.
  it("lists the sections that render, in body order", () => {
    expect(sectionChips({ ...none, faq: true, reviews: true })).toEqual(["reviews", "faq"]);
    expect(
      sectionChips({ options: true, reviews: true, included: true, steps: true, faq: true }),
    ).toEqual(["options", "reviews", "included", "steps", "faq"]);
    expect(sectionChips({ ...none, steps: true, options: true })).toEqual(["options", "steps"]);
  });
});
