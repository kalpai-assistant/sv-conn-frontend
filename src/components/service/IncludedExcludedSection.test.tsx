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

    for (const h of [included, excluded]) {
      expect(h).toHaveClass("text-base", "font-semibold", "text-foreground");
      expect(h).not.toHaveClass("text-success");
    }
    expect(screen.getByText("Ceiling").closest("li")).toHaveClass("text-sm", "text-foreground");
    expect(screen.getByText("Two coats").closest("li")).toHaveClass("text-sm", "text-foreground");
  });
});
