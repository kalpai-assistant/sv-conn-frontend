/**
 * The week chart's day labels: 12 px, and thinned rather than shrunk (SVC-525).
 *
 * The labels used to be 10 px. The type scale's floor is 12 px. When seven
 * labels don't fit, the axis must drop ticks (every other day) rather than
 * shrink the text or draw them on top of each other.
 *
 * jsdom has no layout, so two things are stubbed. The container gets a fixed
 * width. recharts' measuring span reports 0.6 em per character, at the
 * inherited 16 px because jsdom's getComputedStyle ignores the SVG font-size.
 * A real browser measures the painted 12 px, which fits more labels than this
 * test assumes, so the test errs on the side of thinning.
 *
 * FAILURE CAUGHT: the axis going back to sub-12 px text, or being forced to
 * draw every tick (interval 0), so that labels overlap on a narrow chart.
 */
import { cloneElement, type ReactElement } from "react";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";

let width = 294;

vi.mock("recharts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("recharts")>();
  return {
    ...actual,
    // A container of a known size, since jsdom reports every element as 0×0.
    ResponsiveContainer: ({
      children,
    }: {
      children: ReactElement<{ width: number; height: number }>;
    }) => <div>{cloneElement(children, { width, height: 112 })}</div>,
  };
});

import { WeekEarningsChart } from "@/components/provider/WeekEarningsChart";

const realRect = HTMLElement.prototype.getBoundingClientRect;

beforeAll(() => {
  HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
    if (this.id !== "recharts_measurement_span") return realRect.call(this);
    const px = parseFloat(this.style.fontSize) || 16;
    const w = (this.textContent ?? "").length * px * 0.6;
    return { width: w, height: px, top: 0, left: 0, right: w, bottom: px, x: 0, y: 0, toJSON() {} };
  };
});

afterAll(() => {
  HTMLElement.prototype.getBoundingClientRect = realRect;
});

beforeEach(() => {
  vi.setSystemTime(new Date("2026-09-20T10:00:00Z"));
});

// A full week, Mon 14 – Sun 20 Sept 2026, so every day has a label.
const WEEK = [14, 15, 16, 17, 18, 19, 20].map((d) => ({
  booking_id: `b${d}`,
  service_name: "Bathroom deep cleaning",
  completed_at: `2026-09-${d}T06:00:00Z`,
  payout_amount: 300 + d,
  tip_amount: 0,
}));

function tickLabels(container: HTMLElement) {
  return [...container.querySelectorAll(".recharts-cartesian-axis-tick text")];
}

describe("the week chart's day labels", () => {
  it("are painted at 12 px", () => {
    width = 294;
    const { container } = render(<WeekEarningsChart bookings={WEEK} />);

    const all = tickLabels(container);
    expect(all.length).toBeGreaterThan(0);
    for (const t of all) expect(t.getAttribute("font-size")).toBe("12");
  });

  it("show all seven days at a 360 px phone's chart width", () => {
    // 360 px − 2 × 16 px page padding − 2 × 16 px card padding − 2 px border.
    width = 294;
    const { container } = render(<WeekEarningsChart bookings={WEEK} />);

    expect(tickLabels(container).map((t) => t.textContent)).toEqual([
      "M",
      "T",
      "W",
      "T",
      "F",
      "S",
      "S",
    ]);
  });

  it("drop to every other day, rather than overlap, when seven don't fit", () => {
    width = 70;
    const { container } = render(<WeekEarningsChart bookings={WEEK} />);

    expect(tickLabels(container).map((t) => t.textContent)).toEqual(["M", "W", "F", "S"]);
  });
});
