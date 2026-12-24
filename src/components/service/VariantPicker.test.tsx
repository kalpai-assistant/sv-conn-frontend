/**
 * SVC-496: each option row's price from the service's from-prices row.
 */
import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { API_ServiceFromPrice } from "@/hooks/useApi";
import type { ServiceVariant } from "@/lib/mock-data";
import { VariantPicker } from "@/components/service/VariantPicker";
import { VARIANT_NO_PROS_TEXT, VARIANT_OUT_OF_RANGE_TEXT } from "@/lib/tile-price-state";

const variant = (id: string, label: string, price: number): ServiceVariant => ({
  id,
  label,
  subcategory: null,
  price,
  payout: 0,
});
const VARIANTS = [
  variant("v1", "1 bathroom", 499),
  variant("v2", "2 bathrooms", 798),
  variant("v3", "3 bathrooms", 1099),
  variant("v4", "4 bathrooms", 1399),
];
const ROW: API_ServiceFromPrice = {
  service_id: "s",
  from_price: 500,
  served: true,
  variants: [
    { variant_id: "v1", from_price: 500.6, outside_recommended_range: false },
    { variant_id: "v2", from_price: 1000, outside_recommended_range: true },
    { variant_id: "v3", from_price: null, outside_recommended_range: false },
    // v4 has no entry: catalogue price.
  ],
};

const renderPicker = (fromPrices?: API_ServiceFromPrice, selectedId = "v1") => {
  const onSelect = vi.fn();
  render(
    <VariantPicker
      variants={VARIANTS}
      selectedId={selectedId}
      onSelect={onSelect}
      fromPrices={fromPrices}
    />,
  );
  const rowFor = (label: string) =>
    screen.getAllByTestId("variant-row").find((r) => r.textContent?.includes(label))!;
  return { onSelect, rowFor };
};

describe("VariantPicker rows", () => {
  it("shows catalogue prices with no from-prices row", () => {
    const { rowFor } = renderPicker(undefined);
    expect(within(rowFor("1 bathroom")).getByText("₹499")).toBeInTheDocument();
    expect(rowFor("1 bathroom").textContent).not.toContain("from");
    expect(screen.queryByText(VARIANT_NO_PROS_TEXT)).not.toBeInTheDocument();
    for (const r of screen.getAllByRole("radio")) expect(r).toBeEnabled();
  });

  it("shows from ₹X, floored, for a priced option", () => {
    const { rowFor } = renderPicker(ROW);
    expect(rowFor("1 bathroom").textContent).toContain("from ₹500");
    expect(rowFor("1 bathroom").textContent).not.toContain(VARIANT_OUT_OF_RANGE_TEXT);
  });

  it("labels an out-of-range fallback", () => {
    const { rowFor } = renderPicker(ROW);
    const r = rowFor("2 bathrooms");
    expect(r.textContent).toContain("from ₹1,000");
    expect(within(r).getByText(VARIANT_OUT_OF_RANGE_TEXT)).toBeInTheDocument();
  });

  it("greys an option with no pros: No pros, disabled, can't be selected", async () => {
    const { rowFor, onSelect } = renderPicker(ROW);
    const r = rowFor("3 bathrooms");
    expect(within(r).getByText(VARIANT_NO_PROS_TEXT)).toBeInTheDocument();
    expect(r.textContent).not.toContain("₹");
    expect(r).toHaveAttribute("aria-disabled", "true");
    expect(r).toHaveClass("opacity-50");
    const radio = within(r).getByRole("radio");
    expect(radio).toBeDisabled();

    await userEvent.click(r);
    expect(onSelect).not.toHaveBeenCalled();
    expect(radio).not.toBeChecked();
  });

  it("never shows a greyed option as selected", () => {
    renderPicker(ROW, "v3");
    expect(within(screen.getAllByTestId("variant-row")[2]).getByRole("radio")).not.toBeChecked();
  });

  it("keeps the catalogue price for an option the row doesn't list", () => {
    const { rowFor } = renderPicker(ROW);
    const r = rowFor("4 bathrooms");
    expect(within(r).getByText("₹1,399")).toBeInTheDocument();
    expect(within(r).getByRole("radio")).toBeEnabled();
  });

  it("selects an enabled option", async () => {
    const { rowFor, onSelect } = renderPicker(ROW);
    await userEvent.click(rowFor("2 bathrooms"));
    expect(onSelect).toHaveBeenCalledWith("v2");
  });
});

// ---------------------------------------------------------------------------
// SVC-533: exactly 2 options in one group read as side-by-side cards.
// ---------------------------------------------------------------------------

const grouped = (id: string, label: string, subcategory: string | null): ServiceVariant => ({
  ...variant(id, label, 999),
  subcategory,
});
const renderWith = (variants: ServiceVariant[], fromPrices?: API_ServiceFromPrice) => {
  const onSelect = vi.fn();
  const view = render(
    <VariantPicker
      variants={variants}
      selectedId={variants[0].id}
      onSelect={onSelect}
      fromPrices={fromPrices}
    />,
  );
  return { onSelect, unmount: view.unmount };
};
/** The layout of each group's container, in order. */
const layouts = () =>
  [...document.querySelectorAll("[data-layout]")].map((el) => ({
    layout: el.getAttribute("data-layout"),
    cols: el.classList.contains("grid-cols-3")
      ? 3
      : el.classList.contains("grid-cols-2")
        ? 2
        : null,
    rows: el.querySelectorAll('[data-testid="variant-row"]').length,
  }));

describe("VariantPicker cards vs list (SVC-533)", () => {
  // FAILURE CAUGHT: the card threshold drifting off 2 (Tushar's decision:
  // cards only for exactly 2 options; a name + price is a full-width row
  // anywhere else in the app, and 3 cards left a lopsided half row), e.g.
  // back to `<= 3`, which puts Waxing in cards again.
  it("2 ungrouped → 2 cards side by side; 3 (Waxing) → the list; 4 → the list", () => {
    const { unmount } = render(
      <VariantPicker variants={VARIANTS.slice(0, 2)} selectedId="v1" onSelect={vi.fn()} />,
    );
    expect(layouts()).toEqual([{ layout: "cards", cols: 2, rows: 2 }]);
    unmount();

    const three = render(
      <VariantPicker variants={VARIANTS.slice(0, 3)} selectedId="v1" onSelect={vi.fn()} />,
    );
    expect(layouts()).toEqual([{ layout: "list", cols: null, rows: 3 }]);
    three.unmount();

    render(<VariantPicker variants={VARIANTS} selectedId="v1" onSelect={vi.fn()} />);
    expect(layouts()).toEqual([{ layout: "list", cols: null, rows: 4 }]);
  });

  // FAILURE CAUGHT: counting per group instead of per service — Urinal
  // cleaning (Residential + Commercial, 2 + 1) would get a 2-card group, and
  // a 2-option service under one heading would lose its cards; or 3 under
  // one heading (Mattress) going back to cards.
  it("2 under one heading → cards; 3 under one heading (Mattress) → list; 2 + 1 in two groups → list", () => {
    const two = renderWith([
      grouped("a", "Single", "Cleaning"),
      grouped("b", "Double", "Cleaning"),
    ]);
    expect(layouts()).toEqual([{ layout: "cards", cols: 2, rows: 2 }]);
    expect(screen.getAllByText("Cleaning")).toHaveLength(1);
    two.unmount();

    const { unmount } = renderWith([
      grouped("a", "Single", "Cleaning"),
      grouped("b", "Double", "Cleaning"),
      grouped("c", "King", "Cleaning"),
    ]);
    expect(layouts()).toEqual([{ layout: "list", cols: null, rows: 3 }]);
    expect(screen.getAllByText("Cleaning")).toHaveLength(1);
    unmount();

    renderWith([
      grouped("a", "1 urinal", "Residential"),
      grouped("b", "2 urinals", "Residential"),
      grouped("c", "Per block", "Commercial"),
    ]);
    expect(layouts()).toEqual([
      { layout: "list", cols: null, rows: 2 },
      { layout: "list", cols: null, rows: 1 },
    ]);
  });

  // FAILURE CAUGHT: the card markup dropping an SVC-496 state that the list
  // tests above only check on the list path — a greyed option becoming
  // pickable, or the out-of-range note vanishing.
  it("cards keep from ₹X, the out-of-range note and a disabled No pros", async () => {
    const card = (label: string) =>
      screen.getAllByTestId("variant-row").find((r) => r.textContent?.includes(label))!;

    const priced = renderWith(VARIANTS.slice(0, 2), ROW);
    expect(layouts()[0].layout).toBe("cards");
    expect(card("1 bathroom").textContent).toContain("from ₹500");
    expect(within(card("2 bathrooms")).getByText(VARIANT_OUT_OF_RANGE_TEXT)).toBeInTheDocument();
    await userEvent.click(card("2 bathrooms"));
    expect(priced.onSelect).toHaveBeenCalledWith("v2");
    priced.unmount();

    const { onSelect } = renderWith([VARIANTS[0], VARIANTS[2]], ROW);
    expect(layouts()[0].layout).toBe("cards");
    const greyed = card("3 bathrooms");
    expect(within(greyed).getByText(VARIANT_NO_PROS_TEXT)).toBeInTheDocument();
    expect(greyed).toHaveAttribute("aria-disabled", "true");
    expect(greyed).toHaveClass("opacity-50");
    expect(within(greyed).getByRole("radio")).toBeDisabled();
    await userEvent.click(greyed);
    expect(onSelect).not.toHaveBeenCalled();
  });

  // FAILURE CAUGHT: an option name cut to "Full arms + legs …" (a line clamp
  // on the card label) — the customer can't tell which option they pick.
  it("never clamps a card's label", () => {
    renderWith([
      grouped("a", "Full arms", null),
      grouped("b", "Full arms + legs + underarms", null),
    ]);
    expect(layouts()[0].layout).toBe("cards");
    for (const row of screen.getAllByTestId("variant-row")) {
      for (const el of row.querySelectorAll("*")) {
        expect(String(el.className)).not.toMatch(/line-clamp|truncate/);
      }
    }
  });

  // FAILURE CAUGHT: "Double/Queen" breaking mid-word ("Double/Qu|een") in a
  // narrow card, because Chrome won't wrap after "/" — or the fix changing
  // the label's text, which names the radio.
  it("lets a card label wrap after '/', with its text unchanged", () => {
    renderWith([grouped("a", "Single", "Cleaning"), grouped("b", "Double/Queen", "Cleaning")]);
    expect(layouts()[0].layout).toBe("cards");
    const card = screen.getAllByTestId("variant-row")[1];
    expect(card.querySelector("wbr")).not.toBeNull();
    expect(card.querySelector("wbr")?.previousSibling?.textContent).toMatch(/\/$/);
    expect(within(card).getByRole("radio")).toBeInTheDocument();
    expect(card.textContent).toContain("Double/Queen");
  });
});

// SVC-533 F5: at font scale 1.3 the Waxing list overflowed the sheet (rows
// 370 px on a 339 px screen, "No pros" cut off, label "Full arms + legs +
// unde…"). jsdom has no layout, so these lock the two classes that prevent
// it; the device pass at 1.3 is the proof that they do.
describe("VariantPicker list fits the sheet (SVC-533 F5)", () => {
  const WAXING = [
    grouped("a", "Full arms", null),
    grouped("b", "Full legs", null),
    grouped("c", "Full arms + legs + underarms", null),
  ];

  // FAILURE CAUGHT: the fieldset losing min-w-0 — a <fieldset> defaults to
  // min-inline-size: min-content, so one long label widens every row past
  // the sheet's edge.
  it("lets the fieldset shrink to the sheet", () => {
    renderWith(WAXING);
    expect(layouts()[0].layout).toBe("list");
    expect(document.querySelector("fieldset")).toHaveClass("min-w-0");
  });

  // FAILURE CAUGHT: a list label back on one line with "…" (truncate) or
  // clamped — the customer can't read which option they pick, the same rule
  // the cards follow.
  it("wraps a long list label instead of cutting it", () => {
    renderWith(WAXING);
    const row = screen
      .getAllByTestId("variant-row")
      .find((r) => r.textContent?.includes("underarms"))!;
    const label = within(row).getByText("Full arms + legs + underarms");
    expect(label).toHaveClass("break-words");
    for (const el of row.querySelectorAll("*")) {
      expect(String(el.className)).not.toMatch(/truncate|line-clamp|whitespace-nowrap/);
    }
  });
});

// SVC-533 G1 + G2: the option area's spacing and card height.
describe("VariantPicker spacing and card price line (SVC-533 G1, G2)", () => {
  // FAILURE CAUGHT: padding back on the <fieldset>. Chrome lays a fieldset's
  // padding out BELOW its legend, so legend → options was pb-3 + pt-5 =
  // 32 px, and after an Options chip tap the legend sat under the sticky row.
  it("keeps the section padding on a wrapper, not on the fieldset", () => {
    renderWith(VARIANTS.slice(0, 2));
    const fieldset = document.querySelector("fieldset")!;
    expect(String(fieldset.className)).not.toMatch(/(^|\s)(p|pt|py|px)-/);
    expect(fieldset.parentElement).toHaveClass("px-4", "pt-5");
    expect(within(fieldset).getByText("Choose an option").tagName).toBe("LEGEND");
  });

  // FAILURE CAUGHT: "from" and the price back on two lines, which makes
  // every 2-option card a line taller (Tushar's G2), or the line changing
  // the read-out "from ₹X".
  it("puts 'from' and the price on one line in a card", () => {
    renderWith(VARIANTS.slice(0, 2), ROW);
    expect(layouts()[0].layout).toBe("cards");
    const card = screen
      .getAllByTestId("variant-row")
      .find((r) => r.textContent?.includes("1 bathroom"))!;
    const from = within(card).getByText((_, el) => el?.textContent === "from ");
    const line = from.parentElement!;
    expect(line.textContent).toBe("from ₹500");
    expect(line).toHaveClass("block");
    for (const el of [from, ...line.children]) {
      expect(el).not.toHaveClass("block");
    }
  });
});
