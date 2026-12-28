/**
 * The shared job vocabulary (SVC-296, SVC-274).
 *
 * `dueIn` and `currentJob` are new for the Home worklist; the rest moved out of
 * the Jobs page unchanged so both screens read from one definition.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Booking } from "@/lib/mock-data";
import {
  currentJob,
  dueIn,
  endedAt,
  isActive,
  proStatusLabel,
  statusLabel,
  statusPillClass,
  statusText,
} from "@/lib/job-status";
import i18n, { resources } from "@/i18n";
import type { Translate } from "@/i18n";

// Source formats with `toLocaleDateString(undefined, ...)`, so the exact
// short-month spelling ("Sep" vs "Sept") depends on which locale and ICU set
// the host resolves. Build the expected string with the same options so the
// assertion follows the formatter instead of locking a specific spelling.
function formattedDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function job(over: Partial<Booking> = {}): Booking {
  return {
    id: "j1",
    status: "ACCEPTED",
    scheduledAt: "",
    createdAt: "2026-09-14T10:00:00Z",
    statusHistory: [],
  } as unknown as Booking;
}

function at(over: Partial<Booking>): Booking {
  return { ...job(), ...over } as Booking;
}

const NOW = new Date("2026-09-16T12:00:00Z");

// Pin TZ to IST so the created/terminal timestamps resolve to a predictable
// calendar date, independent of the dev or CI host.
const ORIGINAL_TZ = process.env.TZ;
beforeEach(() => {
  process.env.TZ = "Asia/Kolkata";
});
afterEach(() => {
  process.env.TZ = ORIGINAL_TZ;
  vi.useRealTimers();
});

describe("which job is the current one", () => {
  it("takes the furthest along the pipeline, not the first in the list", () => {
    // The statuses are a pipeline: a provider in progress somewhere is not also
    // on their way elsewhere. Only one job can honestly be the current one.
    const jobs = [
      at({ id: "a", status: "ACCEPTED" }),
      at({ id: "b", status: "IN_PROGRESS" }),
      at({ id: "c", status: "EN_ROUTE" }),
    ];

    expect(currentJob(jobs)?.id).toBe("b");
  });

  it("falls back down the pipeline when nothing is further along", () => {
    expect(
      currentJob([at({ id: "a", status: "ACCEPTED" }), at({ id: "c", status: "EN_ROUTE" })])?.id,
    ).toBe("c");
    expect(currentJob([at({ id: "a", status: "ACCEPTED" })])?.id).toBe("a");
  });

  it("returns null when nothing is live", () => {
    // The case Home renders its quiet empty row for.
    expect(currentJob([])).toBeNull();
    expect(currentJob([at({ status: "COMPLETED" })])).toBeNull();
  });
});

describe("how soon a job is due", () => {
  /** A booked slot that passed this long ago. */
  const past = (minutes: number, seconds = 0, over: Partial<Booking> = {}) =>
    at({
      status: "ACCEPTED",
      hasSlot: true,
      scheduledAt: new Date(NOW.getTime() - (minutes * 60 + seconds) * 1000).toISOString(),
      ...over,
    });

  // FAILURE CAUGHT (SVC-557): "now" for a slot hours ago; rounding up, which
  // overstates the delay ("5 min" at 4:59, "1 d" at 23 h 59); or a unit that
  // changes a minute off.
  it.each([
    [0, 0, "now", false],
    [4, 0, "now", false],
    [4, 59, "now", false],
    [5, 0, "Late by 5 min", true],
    [59, 59, "Late by 59 min", true],
    [60, 0, "Late by 1 h", true],
    [23 * 60 + 59, 59, "Late by 23 h", true],
    [24 * 60, 0, "Late by 1 d", true],
    [49 * 60, 0, "Late by 2 d", true],
  ])("%i min %i s past a booked slot reads %s", (minutes, seconds, text, late) => {
    expect(dueIn(past(minutes, seconds), NOW)).toEqual({ text, late });
  });

  // FAILURE CAUGHT: a "book now" job, whose scheduledAt is the booking time,
  // called late five minutes after the customer booked; or a caller that
  // forgets the field getting a false "Late by".
  it.each([false, undefined])("a job with no booked slot (hasSlot %s) stays 'now'", (hasSlot) => {
    expect(dueIn(past(180, 0, { hasSlot }), NOW)).toEqual({ text: "now", late: false });
  });

  // FAILURE CAUGHT: "Late by 2 h" for a job that started on time.
  it.each([
    ["ACCEPTED", true],
    ["EN_ROUTE", true],
    ["IN_PROGRESS", false],
  ] as const)("only a job not yet started can be late: %s", (status, late) => {
    expect(dueIn(past(120, 0, { status }), NOW)).toEqual({
      text: late ? "Late by 2 h" : "now",
      late,
    });
  });

  // FAILURE CAUGHT: a slot that hasn't come yet styled as late.
  it.each(["2026-09-16T12:40:00Z", "2026-09-16T18:00:00Z", "2026-09-17T09:00:00Z"])(
    "a future slot (%s) is never late",
    (scheduledAt) => {
      expect(dueIn(at({ status: "ACCEPTED", hasSlot: true, scheduledAt }), NOW).late).toBe(false);
    },
  );

  it("counts minutes within the hour", () => {
    expect(dueIn(at({ scheduledAt: "2026-09-16T12:40:00Z" }), NOW).text).toBe("in 40 min");
  });

  it("switches to a clock time later the same day", () => {
    // Coarse on purpose: "soon" versus "later" is the decision, and a ticking
    // number on a list is noise.
    expect(dueIn(at({ scheduledAt: "2026-09-16T18:00:00Z" }), NOW).text).toMatch(/\d/);
    expect(dueIn(at({ scheduledAt: "2026-09-16T18:00:00Z" }), NOW).text).not.toMatch(/min/);
  });

  it("names tomorrow rather than a bare clock time", () => {
    expect(dueIn(at({ scheduledAt: "2026-09-17T09:00:00Z" }), NOW).text).toMatch(/tomorrow/i);
  });

  it("says nothing when there is no schedule", () => {
    // Rendering an empty string is right — a blank cell beats an invented one.
    expect(dueIn(at({ scheduledAt: "" }), NOW).text).toBe("");
    expect(dueIn(at({ scheduledAt: "not a date" }), NOW).text).toBe("");
  });
});

describe("what counts as active", () => {
  it.each(["ACCEPTED", "EN_ROUTE", "IN_PROGRESS"])("%s is work in hand", (status) => {
    expect(isActive(at({ status: status as Booking["status"] }))).toBe(true);
  });

  it.each(["COMPLETED", "CANCELLED", "EXPIRED", "REQUESTED"])("%s is not", (status) => {
    expect(isActive(at({ status: status as Booking["status"] }))).toBe(false);
  });
});

describe("when a job ended", () => {
  it("dates it by the terminal transition", () => {
    const ended = at({
      status: "COMPLETED",
      statusHistory: [
        { status: "ACCEPTED", at: "2026-09-10T09:00:00Z" },
        { status: "COMPLETED", at: "2026-09-12T14:30:00Z" },
      ],
    } as Partial<Booking>);

    expect(endedAt(ended)).toBe(formattedDate("2026-09-12T14:30:00Z"));
  });

  it("falls back to the booking date when history is missing", () => {
    expect(endedAt(at({ status: "COMPLETED", statusHistory: [] }))).toBe(
      formattedDate("2026-09-14T10:00:00Z"),
    );
  });
});

describe("job status in the screen's language (SVC-375)", () => {
  const hi = i18n.getFixedT("hi", "common") as Translate;
  const mr = i18n.getFixedT("mr", "common") as Translate;
  const DEVANAGARI_DIGIT = /[\u0966-\u096F]/;

  it("says in English exactly what the English maps say", () => {
    for (const status of Object.keys(statusLabel)) {
      expect(statusText(status)).toBe(statusLabel[status as keyof typeof statusLabel]);
      expect(statusText(status, undefined, { pro: true })).toBe(
        proStatusLabel[status as keyof typeof proStatusLabel],
      );
    }
  });

  it("translates every status, and Assigned for the Pro", () => {
    for (const status of Object.keys(statusLabel)) {
      expect(statusText(status, hi)).not.toBe(statusLabel[status as keyof typeof statusLabel]);
      expect(statusText(status, hi)).not.toMatch(/jobStatus\./);
    }
    expect(statusText("ACCEPTED", mr, { pro: true })).toBe("तुम्हाला दिले");
  });

  it("renders an unknown status as itself", () => {
    expect(statusText("SOMETHING_NEW", hi)).toBe("SOMETHING_NEW");
  });

  it("says when a job is due in hi and mr, with Latin digits", () => {
    expect(dueIn(at({ scheduledAt: "2026-09-16T12:40:00Z" }), NOW, hi, "hi").text).toBe(
      "40 मिनट में",
    );
    expect(dueIn(at({ scheduledAt: "2026-09-16T12:40:00Z" }), NOW, mr, "mr").text).toBe(
      "40 मिनिटांत",
    );
    expect(dueIn(at({ scheduledAt: "2026-09-16T11:00:00Z" }), NOW, mr, "mr").text).toBe("आता");
    for (const scheduledAt of [
      "2026-09-16T18:00:00Z",
      "2026-09-17T09:00:00Z",
      "2026-09-25T09:00:00Z",
    ]) {
      const due = dueIn(at({ scheduledAt }), NOW, mr, "mr").text;
      expect(due).toMatch(/\d/);
      expect(due).not.toMatch(DEVANAGARI_DIGIT);
    }
    expect(dueIn(at({ scheduledAt: "2026-09-17T09:00:00Z" }), NOW, hi, "hi").text).toMatch(/^कल /);
  });

  // FAILURE CAUGHT (SVC-557): a late job in English on a Hindi or Marathi
  // screen, or the raw key, or the wrong plural form.
  it("says how late in hi and mr", () => {
    const late = (minutes: number, t: Translate, lang: "hi" | "mr") =>
      dueIn(
        at({
          status: "ACCEPTED",
          hasSlot: true,
          scheduledAt: new Date(NOW.getTime() - minutes * 60_000).toISOString(),
        }),
        NOW,
        t,
        lang,
      ).text;
    expect([25, 60, 180, 1440, 2880].map((m) => late(m, hi, "hi"))).toEqual([
      "25 मिनट की देरी",
      "1 घंटे की देरी",
      "3 घंटे की देरी",
      "1 दिन की देरी",
      "2 दिन की देरी",
    ]);
    expect([25, 60, 180, 1440, 2880].map((m) => late(m, mr, "mr"))).toEqual([
      "25 मिनिटे उशीर",
      "1 तास उशीर",
      "3 तास उशीर",
      "1 दिवस उशीर",
      "2 दिवस उशीर",
    ]);
  });

  it("dates a finished job in mr with Latin digits", () => {
    const ended = endedAt(job(), "mr");
    expect(ended).toMatch(/2026/);
    expect(ended).not.toMatch(DEVANAGARI_DIGIT);
  });
});

describe("status pill tone (SVC-522)", () => {
  // FAILURE CAUGHT: the pastel `bg-blue-100 text-blue-700` maps coming back,
  // or a status moved to the wrong tone. Those maps had no dark twin, so a
  // pastel pill sat on a dark card, and the customer and SP lists disagreed
  // about what colour a status was.
  it.each([
    ["REQUESTED", "bg-warning/10 text-warning"],
    ["ACCEPTED", "bg-primary/10 text-primary"],
    ["EN_ROUTE", "bg-primary/10 text-primary"],
    ["IN_PROGRESS", "bg-primary/10 text-primary"],
    ["COMPLETED", "bg-success/10 text-success"],
    ["CANCELLED", "bg-destructive/10 text-destructive"],
    ["EXPIRED", "bg-muted text-muted-foreground"],
  ])("%s wears %s", (status, classes) => {
    expect(statusPillClass(status)).toBe(classes);
  });

  // FAILURE CAUGHT: a status the backend adds before the app knows it
  // rendering an unstyled pill (`undefined` in the class list).
  it("an unknown status wears muted", () => {
    expect(statusPillClass("SOMETHING_NEW")).toBe("bg-muted text-muted-foreground");
  });

  // FAILURE CAUGHT: a status string that names an Object.prototype member
  // ("constructor", "toString") finding the inherited function in the tone
  // map and rendering class "undefined" instead of falling back to muted.
  it.each(["constructor", "toString", "__proto__"])("%s wears muted", (status) => {
    expect(statusPillClass(status)).toBe("bg-muted text-muted-foreground");
  });
});

describe("customer status labels (SVC-522)", () => {
  const STATUSES = [
    "REQUESTED",
    "ACCEPTED",
    "EN_ROUTE",
    "IN_PROGRESS",
    "COMPLETED",
    "CANCELLED",
    "EXPIRED",
    "UNKNOWN",
  ];
  const label = (lang: "en" | "hi" | "mr", status: string) =>
    ((resources[lang].common as { jobStatus?: { customer?: Record<string, string> } }).jobStatus
      ?.customer ?? {})[status];

  // FAILURE CAUGHT: StatusPill asks for `jobStatus.customer.${status}`, a
  // template key the keys-used test can't read. A missing one renders the key
  // path on the customer's Bookings list, and a hi/mr copy of the English is
  // an untranslated pill the parity test passes.
  it.each(STATUSES)("%s has a label in en, hi and mr, translated", (status) => {
    expect(label("en", status), "en").toBeTruthy();
    for (const lang of ["hi", "mr"] as const) {
      expect(label(lang, status), lang).toBeTruthy();
      expect(label(lang, status), lang).not.toBe(label("en", status));
    }
  });
});
