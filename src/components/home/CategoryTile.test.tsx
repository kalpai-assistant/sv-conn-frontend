/**
 * A long one-word tile label breaks with a hyphen, never mid-letter (SVC-529 F1).
 *
 * Chromium's `hyphens: auto` won't hyphenate a capitalised word, so on a 68 px
 * tile "Miscellaneous" fell to `break-words` and read "Miscellaneou / s". The
 * tile now gives each word of 10+ letters one soft hyphen near its middle. It
 * shows only if the line actually breaks there, so a word that fits looks
 * the same. Screen readers and search still get the plain name.
 */
import { describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { CategoryTile } from "@/components/home/CategoryTile";

const SHY = "\u00AD";

/**
 * The label as the phone draws it: its text, with SHY where CSS draws a soft
 * hyphen. The hyphen is generated content (jsdom has none), so it is read
 * from the marker span, which must carry the generated-content class.
 */
function label(name: string) {
  cleanup(); // one tile at a time, so a test can read several labels
  render(<CategoryTile name={name} slug="pet-care" onClick={vi.fn()} />);
  const span = screen.getByRole("button").querySelector("span.hyphens-auto")!;
  return [...span.childNodes]
    .map((node) => {
      if (node.nodeType === Node.TEXT_NODE) return node.textContent;
      const el = node as HTMLElement;
      expect(el.dataset.shy).toBe("");
      // Built in pieces: Tailwind scans test sources too, and the whole
      // literal here would emit a second, junk `content: "\\00ad"` rule.
      expect(el).toHaveClass(["before:content-['", "\\", "00ad']"].join(""));
      expect(el).toHaveAttribute("aria-hidden", "true");
      expect(el.textContent).toBe("");
      return SHY;
    })
    .join("");
}

describe("CategoryTile label hyphenation (SVC-529)", () => {
  // FAILURE CAUGHT: no break opportunity (the mid-letter break comes back), a
  // hyphen at the very edge ("M-iscellaneous", "Miscellaneou-s"), or more than
  // one per word.
  it.each(["Miscellaneous", "Improvement", "Electricians", "Pestcontrolling"])(
    "gives '%s' exactly one soft hyphen, at least 4 letters from each end",
    (word) => {
      const text = label(word);
      expect(text.split(SHY)).toHaveLength(2);
      const [left, right] = text.split(SHY);
      expect(left + right).toBe(word);
      expect(left.length).toBeGreaterThanOrEqual(4);
      expect(right.length).toBeGreaterThanOrEqual(4);
    },
  );

  // FAILURE CAUGHT: the break lands off-centre, e.g. "Miscellan-eous", where
  // the phone shows the longer half overflowing anyway.
  it("splits Miscellaneous as Miscel-laneous", () => {
    expect(label("Miscellaneous")).toBe(`Miscel${SHY}laneous`);
  });

  // FAILURE CAUGHT: over-hyphenation: short words, or every label, get a
  // soft hyphen and break where they never needed to.
  it.each(["Pet Care", "Salon & Spa for Women", "AC & Appliance Repair", "Carpenter"])(
    "leaves '%s' alone (no word of 10+ letters)",
    (name) => {
      expect(label(name)).toBe(name);
    },
  );

  // FAILURE CAUGHT: punctuation counted as letters or split off its word
  // ("Electrician" + "," on the next line), or the long word in a multi-word
  // label left to break mid-letter.
  it("hyphenates per word, letters only, keeping punctuation on its word", () => {
    expect(label("Electrician, Plumber & Carpenter")).toBe(
      `Elect${SHY}rician, Plumber & Carpenter`,
    );
    expect(label("Painting & Home Improvement")).toBe(`Painting & Home Impro${SHY}vement`);
  });

  // FAILURE CAUGHT: a second break forced into a word that already has one
  // (a hyphen, a slash, or its own soft hyphen), including one at the word's
  // edge, where the letters-only match alone would still hyphenate it.
  it.each([
    "Deep-cleaning-service",
    "Kitchen/Bathroomcleaning",
    `Waterproof${SHY}ingservice`,
    "Waterproofing/",
    "Waterproofing-",
  ])("leaves '%s' as it is", (name) => {
    expect(label(name)).toBe(name);
  });

  // FAILURE CAUGHT: the soft hyphen reaching the accessible name or the text a
  // query sees, so a screen reader spells it out and getByText stops finding
  // the tile.
  it("keeps the accessible name and the label's text plain", () => {
    render(<CategoryTile name="Miscellaneous" slug="miscellaneous" onClick={vi.fn()} />);
    const tile = screen.getByRole("button", { name: "Miscellaneous" });
    expect(tile).toBeInTheDocument();
    expect(tile.textContent).toBe("Miscellaneous");
    const text = screen.getByText("Miscellaneous");
    expect(text).toHaveClass("hyphens-auto");
    expect(text.querySelectorAll("[data-shy]")).toHaveLength(1);
  });
});
