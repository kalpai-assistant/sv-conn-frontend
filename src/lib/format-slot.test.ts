/**
 * The booking card's slot line (SVC-530): "Today, 4:00–5:00 PM".
 *
 * Every time here is written with its +05:30 offset, and "now" is pinned with
 * fake timers, so each test names the IST wall clock it means. The file must
 * pass under TZ=UTC and TZ=Asia/Kolkata alike: the slot is in Asia/Kolkata
 * whatever zone the phone is set to. The edge tests near midnight are the ones
 * a device-local implementation fails under TZ=UTC.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { formatSlot } from "./format-slot";

function at(iso: string) {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(iso));
}

afterEach(() => {
  vi.useRealTimers();
});

// Friday 18 Dec 2026, mid-morning IST.
const NOW = "2026-12-18T10:00:00+05:30";

describe("formatSlot: day word", () => {
  it("says Today for the same IST calendar day, with a same-half range", () => {
    // FAILURE CAUGHT: the day word or the range is missing, or the PM suffix
    // is printed on both ends ("4:00 PM–5:00 PM").
    at(NOW);
    expect(formatSlot("2026-12-18T16:00:00+05:30", 60)).toBe("Today, 4:00–5:00 PM");
  });

  it("says Tomorrow for the next IST day", () => {
    // FAILURE CAUGHT: an off-by-one day difference labels tomorrow as Today
    // or as a weekday.
    at(NOW);
    expect(formatSlot("2026-12-19T10:00:00+05:30", 60)).toBe("Tomorrow, 10:00–11:00 AM");
  });

  it("says Yesterday for the previous IST day", () => {
    // FAILURE CAUGHT: a negative day difference falls through to the date
    // form, so a past booking from yesterday reads "Thu, 17 Dec".
    at(NOW);
    expect(formatSlot("2026-12-17T09:00:00+05:30")).toBe("Yesterday, 9:00 AM");
  });

  it("names any other day as weekday, day and month, without the current year", () => {
    // FAILURE CAUGHT: a wrong weekday or month table, or the year printed for
    // a date in the current year.
    at(NOW);
    expect(formatSlot("2026-12-12T09:00:00+05:30")).toBe("Sat, 12 Dec, 9:00 AM");
    expect(formatSlot("2026-12-26T09:00:00+05:30")).toBe("Sat, 26 Dec, 9:00 AM");
  });

  it("appends the year only when it isn't the current year", () => {
    // FAILURE CAUGHT: the year dropped for a booking in another year, so
    // "13 Dec" is ambiguous on a past-tab card a year old.
    at(NOW);
    expect(formatSlot("2027-03-13T09:00:00+05:30")).toBe("Sat, 13 Mar 2027, 9:00 AM");
    expect(formatSlot("2025-12-13T16:00:00+05:30")).toBe("Sat, 13 Dec 2025, 4:00 PM");
  });
});

describe("formatSlot: IST, not the device's zone", () => {
  it("counts a 12:15 AM booking as Tomorrow when it is 11:45 PM in IST", () => {
    // FAILURE CAUGHT: the day computed in the device's zone. Both instants
    // fall on 18 Dec in UTC, so a phone set to UTC would say "Today".
    at("2026-12-18T23:45:00+05:30");
    expect(formatSlot("2026-12-19T00:15:00+05:30")).toBe("Tomorrow, 12:15 AM");
  });

  it("counts an 11:30 PM booking as Yesterday just after midnight IST", () => {
    // FAILURE CAUGHT: the same bug in the other direction. Both instants fall
    // on 17 Dec in UTC.
    at("2026-12-18T00:15:00+05:30");
    expect(formatSlot("2026-12-17T23:30:00+05:30")).toBe("Yesterday, 11:30 PM");
  });

  it("takes the current year from IST on New Year's night", () => {
    // FAILURE CAUGHT: "this year" read in the device's zone. At 00:30 IST on
    // 1 Jan 2027 it is still 2026 in UTC, which would print "5 Jan 2027".
    at("2027-01-01T00:30:00+05:30");
    expect(formatSlot("2027-01-05T09:00:00+05:30")).toBe("Tue, 5 Jan, 9:00 AM");
  });
});

describe("formatSlot: time", () => {
  it("writes both suffixes when the range crosses noon", () => {
    // FAILURE CAUGHT: the suffix collapsed to one end, "11:30–12:30 PM",
    // which reads as an hour past noon.
    at(NOW);
    expect(formatSlot("2026-12-18T11:30:00+05:30", 60)).toBe("Today, 11:30 AM–12:30 PM");
  });

  it("shows the start only when no duration is known", () => {
    // FAILURE CAUGHT: an undefined duration turned into "4:00–4:00 PM" or a
    // NaN end time. Bookings carry no duration today, so this is what every
    // card shows.
    at(NOW);
    expect(formatSlot("2026-12-18T16:00:00+05:30")).toBe("Today, 4:00 PM");
    expect(formatSlot("2026-12-18T16:00:00+05:30", 0)).toBe("Today, 4:00 PM");
  });

  it("maps noon and midnight to 12, not 0", () => {
    // FAILURE CAUGHT: hour % 12 without the 12 fallback prints "0:00 PM".
    at(NOW);
    expect(formatSlot("2026-12-18T12:00:00+05:30")).toBe("Today, 12:00 PM");
    expect(formatSlot("2026-12-18T12:00:00+05:30", 60)).toBe("Today, 12:00–1:00 PM");
    expect(formatSlot("2026-12-19T00:00:00+05:30")).toBe("Tomorrow, 12:00 AM");
  });

  it("writes both suffixes when the range runs past midnight", () => {
    // FAILURE CAUGHT: an end hour of 24+ printed as "13:00" or "0:00".
    at(NOW);
    expect(formatSlot("2026-12-18T23:00:00+05:30", 120)).toBe("Today, 11:00 PM–1:00 AM");
  });
});

describe("formatSlot: input", () => {
  it("returns an empty string for a date it can't read", () => {
    // FAILURE CAUGHT: "Invalid Date" or "NaN:NaN" printed on a card. The empty
    // line is deliberate: the card still shows the service, pill and amount.
    at(NOW);
    expect(formatSlot("")).toBe("");
    expect(formatSlot("not a date")).toBe("");
  });

  it("uses the day words it is given", () => {
    // FAILURE CAUGHT: the words hard-coded in English, so the t() keys the
    // page passes never reach the card.
    at(NOW);
    expect(
      formatSlot("2026-12-19T10:00:00+05:30", undefined, {
        words: { today: "आज", tomorrow: "कल", yesterday: "बीता कल" },
      }),
    ).toBe("कल, 10:00 AM");
  });
});
