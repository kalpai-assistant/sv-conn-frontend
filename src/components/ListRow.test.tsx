/**
 * SVC-549 F5: ListRow, the row every converted screen uses. The acceptance
 * line is "tappable row has pressable"; the rest locks the Spec spacing, the
 * Caption step, the plain look (the group owns the card) and which element
 * each kind of row renders.
 */
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MapPin } from "lucide-react";

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    to,
    ...rest
  }: {
    children: React.ReactNode;
    to: string;
    [k: string]: unknown;
  }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));

import { ListRow } from "@/components/ListRow";

const chevron = (el: Element) => el.querySelector("svg.lucide-chevron-right");

describe("ListRow", () => {
  // FAILURE CAUGHT: a link row without press feedback (the ticket's
  // acceptance), or one that loses its destination.
  it("renders a `to` row as a link with pressable and a chevron", () => {
    render(<ListRow icon={MapPin} label="Saved Addresses" to="/addresses" />);
    const link = screen.getByRole("link", { name: /Saved Addresses/ });
    expect(link).toHaveAttribute("href", "/addresses");
    expect(link).toHaveClass("pressable");
    expect(chevron(link)).not.toBeNull();
  });

  // FAILURE CAUGHT: a button row with no type (submits an enclosing form),
  // no press feedback, or one that still fires while disabled.
  it("renders an `onClick` row as a type=button button that respects disabled", () => {
    const onClick = vi.fn();
    const { rerender } = render(<ListRow label="Email" onClick={onClick} />);
    const button = screen.getByRole("button", { name: "Email" });
    expect(button).toHaveAttribute("type", "button");
    expect(button).toHaveClass("pressable");
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(<ListRow label="Email" onClick={onClick} disabled />);
    fireEvent.click(screen.getByRole("button", { name: "Email" }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  // FAILURE CAUGHT: a read-only row that looks tappable (press scale, hover
  // fill, chevron) and promises a screen that isn't there (SVC-277).
  it("renders a static row with no pressable, no hover fill and no chevron", () => {
    const { container } = render(<ListRow label="Version" caption="2.1.0" />);
    const row = container.firstElementChild!;
    expect(row.tagName).toBe("DIV");
    expect(row).not.toHaveClass("pressable");
    expect(row.className).not.toMatch(/hover:/);
    expect(chevron(row)).toBeNull();
  });

  // FAILURE CAUGHT: Spec spacing drifting (p-4 gap-3), or a row growing its
  // own border/background, which inside a ListGroup draws a card in a card.
  it.each([
    ["link", { to: "/x" }],
    ["button", { onClick: () => {} }],
    ["static", {}],
  ] as const)("is a plain p-4 gap-3 row (%s)", (_, extra) => {
    const { container } = render(<ListRow label="Row" {...extra} />);
    const row = container.firstElementChild!;
    expect(row).toHaveClass("flex", "items-center", "p-4", "gap-3");
    // SVC-535: the fixed size is opt-in; the provider screens use this default.
    expect(row).not.toHaveClass("min-h-14");
    expect(row.className).not.toMatch(/\b(border|bg-card|rounded)/);
  });

  // FAILURE CAUGHT (SVC-535): the customer profile's rows drifting off the
  // ticket's 56 px row (`h-14 px-4`), or keeping `p-4` on top of it so a
  // caption row grows back to 70 px.
  it.each([
    ["link", { to: "/x" }],
    ["button", { onClick: () => {} }],
    ["static", {}],
  ] as const)('size="fixed" is a 56 px px-4 row (%s)', (_, extra) => {
    const { container } = render(<ListRow label="Row" size="fixed" {...extra} />);
    const row = container.firstElementChild!;
    expect(row).toHaveClass("flex", "items-center", "gap-3", "min-h-14", "px-4", "py-2");
    expect(row).not.toHaveClass("p-4");
  });

  // FAILURE CAUGHT (SVC-535): Log out / Delete account rows not red, or the
  // destructive tone leaking into the default row every other screen uses.
  it('tone="destructive" colours the label and icon; the default does not', () => {
    const { rerender } = render(
      <ListRow icon={MapPin} label="Logout" onClick={() => {}} tone="destructive" />,
    );
    const button = screen.getByRole("button", { name: "Logout" });
    expect(screen.getByText("Logout")).toHaveClass("text-destructive");
    expect(screen.getByText("Logout")).not.toHaveClass("text-foreground");
    expect(button.querySelector("svg.lucide-map-pin")).toHaveClass("text-destructive");

    rerender(<ListRow icon={MapPin} label="Logout" onClick={() => {}} />);
    expect(screen.getByText("Logout")).toHaveClass("text-foreground");
    expect(screen.getByText("Logout")).not.toHaveClass("text-destructive");
    expect(
      screen.getByRole("button", { name: "Logout" }).querySelector("svg.lucide-map-pin"),
    ).toHaveClass("text-muted-foreground");
  });

  // FAILURE CAUGHT: the caption off the Caption step, or untruncated so a
  // long address wraps the row to three lines.
  it("renders the caption at the Caption step, truncated", () => {
    render(<ListRow label="Saved Addresses" caption="2 saved · Home in use" to="/addresses" />);
    expect(screen.getByText("2 saved · Home in use")).toHaveClass(
      "text-xs",
      "font-medium",
      "text-muted-foreground",
      "truncate",
    );
  });

  // FAILURE CAUGHT: the trailing slot dropped, put on the wrong side of the
  // chevron, or `chevron={false}` ignored (Notifications hides it when on).
  it("puts trailing content before the chevron, and hides the chevron on request", () => {
    const { rerender } = render(
      <ListRow label="Service alerts" to="/service-alerts" trailing={<span>2 active</span>} />,
    );
    const link = screen.getByRole("link", { name: /Service alerts/ });
    const count = screen.getByText("2 active");
    expect(
      count.compareDocumentPosition(chevron(link)!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    rerender(
      <ListRow
        label="Notifications"
        onClick={() => {}}
        chevron={false}
        trailing={<span>On</span>}
      />,
    );
    expect(chevron(screen.getByRole("button", { name: /Notifications/ }))).toBeNull();
  });
});
