/**
 * The period picker's four-tab form (SVC-525), now the shared Segmented's
 * dense label (SVC-526 F1).
 *
 * FAILURE CAUGHT: whitespace-nowrap coming back on the four-tab segment. At
 * text-xs and Android font scale 1.0, "This month" needs 64 px inside a 60 px
 * tab on a 339 px phone, so a no-wrap label runs past its pill. The three-tab
 * form keeps text-sm on one line, which fits.
 */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";

import { RangeTabs } from "@/components/provider/EarningsWindow";

describe("RangeTabs label fit", () => {
  it("four tabs: text-xs labels may wrap to two tight lines", () => {
    render(
      <RangeTabs ranges={["today", "week", "month", "all"]} value="week" onChange={() => {}} />,
    );
    const tabs = screen.getAllByRole("radio");
    expect(tabs).toHaveLength(4);
    for (const tab of tabs) {
      expect(tab).toHaveClass("text-xs", "leading-tight");
      expect(tab).not.toHaveClass("whitespace-nowrap");
    }
  });

  it("three tabs keep text-sm on one line", () => {
    render(<RangeTabs ranges={["today", "week", "month"]} value="week" onChange={() => {}} />);
    for (const tab of screen.getAllByRole("radio")) {
      expect(tab).toHaveClass("text-sm", "whitespace-nowrap");
    }
  });
});
