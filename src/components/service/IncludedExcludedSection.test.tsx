/**
 * SVC-533 (SS4): "What's covered" stacks its two lists.
 */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { IncludedExcludedSection } from "@/components/service/IncludedExcludedSection";

describe("IncludedExcludedSection layout", () => {
  // FAILURE CAUGHT: the two-column grid coming back — at 339 px each column
  // is ~150 px and items wrap a word per line — or the sub-heading going
  // back to green text (ticket: neutral heading, colour only on the icons).
  it("stacks included over excluded in one column, with neutral headings", () => {
    render(<IncludedExcludedSection included={["Two coats"]} excluded={["Ceiling"]} />);

    const included = screen.getByRole("heading", { name: "What's included" });
    const excluded = screen.getByRole("heading", { name: "Not included" });
    const grid = included.closest("section")!.querySelector(".grid")!;
    expect(grid).not.toHaveClass("grid-cols-2");
    expect(grid).toHaveClass("grid-cols-1");
    expect(
      included.compareDocumentPosition(excluded) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    for (const h of [included, excluded]) expect(h).not.toHaveClass("text-success");
    expect(screen.getByText("Ceiling").closest("li")).toHaveClass("text-sm", "text-foreground");
    expect(screen.getByText("Two coats").closest("li")).toHaveClass("text-sm", "text-foreground");
  });

  // FAILURE CAUGHT: the sub-headings out-sizing the section they sit in. On
  // the device (F2) "What's included" / "Not included" were text-base
  // semibold under a text-sm "What's covered", so the hierarchy read upside
  // down. Every sheet section heading is h4 text-sm font-semibold; the h5s
  // must be no larger and no heavier, and muted.
  it("keeps the sub-headings under the section heading in size and weight", () => {
    render(<IncludedExcludedSection included={["Two coats"]} excluded={["Ceiling"]} />);

    const SIZE = ["text-xs", "text-sm", "text-base", "text-lg", "text-xl"];
    const WEIGHT = ["font-normal", "font-medium", "font-semibold", "font-bold"];
    const rank = (el: HTMLElement, scale: string[]) => {
      const found = scale.filter((c) => el.classList.contains(c));
      expect(found).toHaveLength(1);
      return scale.indexOf(found[0]);
    };

    const section = screen.getByRole("heading", { name: "What's covered" });
    for (const name of ["What's included", "Not included"]) {
      const sub = screen.getByRole("heading", { name });
      expect(rank(sub, SIZE)).toBeLessThanOrEqual(rank(section, SIZE));
      expect(rank(sub, WEIGHT)).toBeLessThan(rank(section, WEIGHT));
      expect(sub).toHaveClass("text-muted-foreground");
    }
  });
});
