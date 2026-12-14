/**
 * SVC-549 F5: Section, Sections and ListGroup are the spacing and grouping
 * that E2 and E3 inherit on every screen they convert, so a drift here
 * spreads everywhere at once. Class assertions on purpose: the classes are
 * the contract (the Spec's space-y-6 / 12 px / gap-3, the Title step, the
 * grouped surface card).
 */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";

import { ListGroup, Section, Sections } from "@/components/Section";

describe("Section", () => {
  // FAILURE CAUGHT: the 12 px header-to-content gap and the gap-3 between
  // children dropped or changed, so every converted screen's rhythm drifts.
  it("puts 12 px between the header and the content, and between children", () => {
    render(
      <Section title="Settings">
        <p>a</p>
        <p>b</p>
      </Section>,
    );
    expect(screen.getByRole("region", { name: "Settings" })).toHaveClass(
      "flex",
      "flex-col",
      "gap-3",
    );
  });

  // FAILURE CAUGHT: the title drifting off the Title step, or losing its
  // heading role / the region name screens and their tests rely on.
  it("renders the title as an h2 at the Title step that names the region", () => {
    render(<Section title="Your work">x</Section>);
    const heading = screen.getByRole("heading", { level: 2, name: "Your work" });
    expect(heading).toHaveClass("text-base", "font-semibold");
    expect(screen.getByRole("region", { name: "Your work" })).toContainElement(heading);
  });

  // FAILURE CAUGHT: the action rendered into the content instead of the
  // header row, or dropped when a section has an action but no title.
  it("puts the action in the header row, after the title, with or without a title", () => {
    const { rerender } = render(
      <Section title="Jobs" action={<button>See all</button>}>
        <p>row</p>
      </Section>,
    );
    const heading = screen.getByRole("heading", { name: "Jobs" });
    const action = screen.getByRole("button", { name: "See all" });
    const header = heading.parentElement!;
    expect(header).toContainElement(action);
    expect(header).not.toContainElement(screen.getByText("row"));
    expect(heading.compareDocumentPosition(action) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    rerender(
      <Section action={<button>See all</button>}>
        <p>row</p>
      </Section>,
    );
    expect(screen.getByRole("button", { name: "See all" })).toBeInTheDocument();
  });

  // FAILURE CAUGHT: an untitled, action-less section rendering an empty
  // header, which gap-3 turns into a phantom 12 px above the content.
  it("renders no header when there is no title and no action", () => {
    const { container } = render(
      <Section>
        <p>only</p>
      </Section>,
    );
    const section = container.querySelector("section")!;
    expect(section.children).toHaveLength(1);
    expect(section.firstElementChild).toHaveTextContent("only");
    expect(screen.queryByRole("heading")).toBeNull();
  });

  // FAILURE CAUGHT: `list` not wrapping the rows in the group card, so a
  // section's rows render loose with no card and no dividers.
  it("wraps its children in one ListGroup when `list` is set", () => {
    render(
      <Section title="Money" list>
        <p>payout</p>
        <p>location</p>
      </Section>,
    );
    const group = screen.getByText("payout").parentElement!;
    expect(group).toContainElement(screen.getByText("location"));
    expect(group).toHaveClass("rounded-xl", "border", "bg-card", "divide-y", "overflow-hidden");
  });
});

describe("Sections", () => {
  // FAILURE CAUGHT: the 24 px between sections dropped or changed.
  it("stacks sections space-y-6 apart", () => {
    const { container } = render(
      <Sections>
        <Section>a</Section>
        <Section>b</Section>
      </Sections>,
    );
    expect(container.firstElementChild).toHaveClass("space-y-6");
  });
});

describe("ListGroup", () => {
  // FAILURE CAUGHT: the group losing its surface card (border, bg-card) or
  // its dividers, or gaining a shadow: it's surface level, flat (F4).
  it("is one flat surface card with a divider between rows", () => {
    const { container } = render(
      <ListGroup>
        <p>a</p>
      </ListGroup>,
    );
    const group = container.firstElementChild!;
    expect(group).toHaveClass(
      "rounded-xl",
      "border",
      "border-border",
      "bg-card",
      "divide-y",
      "divide-border",
      "overflow-hidden",
    );
    expect(group.className).not.toMatch(/\bshadow/);
  });

  // FAILURE CAUGHT: a caller's className breaking the shape. The Pro-app
  // group tints the card; a merge that let className win on shape would let
  // it drop the rounding, the clip of the rows' hover fill, or the dividers.
  it("takes a tint from className but keeps its shape", () => {
    const { container } = render(
      <ListGroup className="border-primary/40 bg-primary/5 rounded-none overflow-visible divide-y-0">
        <p>a</p>
      </ListGroup>,
    );
    const group = container.firstElementChild!;
    expect(group).toHaveClass("border-primary/40", "bg-primary/5");
    expect(group).not.toHaveClass("bg-card", "border-border");
    expect(group).toHaveClass("rounded-xl", "overflow-hidden", "divide-y");
    expect(group).not.toHaveClass("rounded-none", "overflow-visible", "divide-y-0");
  });
});
