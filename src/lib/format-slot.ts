/**
 * A booking's slot as one line for the customer's booking card (SVC-530):
 * "Today, 4:00–5:00 PM", "Sat, 13 Dec, 9:00 AM", "Sat, 13 Dec 2027, 9:00 AM".
 *
 * Always in Asia/Kolkata, whatever zone the phone is set to: the service
 * happens in India, and a phone left on UTC must not call a 12:15 AM booking
 * "today" at 11:45 PM. IST has no daylight saving, so the IST wall clock is the
 * UTC clock of the instant moved forward 5 h 30 min. Reading UTC getters off
 * that shifted Date gives the same answer on every device, with no dependence
 * on the WebView's time-zone data.
 *
 * The time and the date are written by hand rather than with `Intl`: the
 * en-IN locale prints "4:00 pm" in lower case, and ICU versions differ between
 * WebViews. Month and weekday names are English; the customer app shows
 * English while I18N_MODE is off. The day words come from the caller, so the
 * page can pass its t() strings.
 */

const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export type SlotDayWords = { today: string; tomorrow: string; yesterday: string };

const ENGLISH_WORDS: SlotDayWords = {
  today: "Today",
  tomorrow: "Tomorrow",
  yesterday: "Yesterday",
};

/** The IST wall clock of an instant, read through the UTC getters. */
function ist(ms: number): Date {
  return new Date(ms + IST_OFFSET_MS);
}

/** Days since the epoch of the IST calendar date. */
function istDayNumber(wall: Date): number {
  return Math.floor(
    Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate()) / DAY_MS,
  );
}

function clock(wall: Date): { text: string; half: "AM" | "PM" } {
  const h = wall.getUTCHours();
  const m = wall.getUTCMinutes();
  return {
    text: `${h % 12 || 12}:${String(m).padStart(2, "0")}`,
    half: h < 12 ? "AM" : "PM",
  };
}

export function formatSlot(
  scheduledAt: string,
  durationMinutes?: number,
  opts: { words?: SlotDayWords } = {},
): string {
  const startMs = new Date(scheduledAt).getTime();
  if (!scheduledAt || Number.isNaN(startMs)) return "";

  const words = opts.words ?? ENGLISH_WORDS;
  const start = ist(startMs);
  const now = ist(Date.now());

  let day: string;
  const diff = istDayNumber(start) - istDayNumber(now);
  if (diff === 0) day = words.today;
  else if (diff === 1) day = words.tomorrow;
  else if (diff === -1) day = words.yesterday;
  else {
    day = `${WEEKDAYS[start.getUTCDay()]}, ${start.getUTCDate()} ${MONTHS[start.getUTCMonth()]}`;
    if (start.getUTCFullYear() !== now.getUTCFullYear()) day += ` ${start.getUTCFullYear()}`;
  }

  const from = clock(start);
  let time: string;
  if (durationMinutes && durationMinutes > 0) {
    const to = clock(ist(startMs + durationMinutes * 60 * 1000));
    time =
      from.half === to.half
        ? `${from.text}–${to.text} ${to.half}`
        : `${from.text} ${from.half}–${to.text} ${to.half}`;
  } else {
    time = `${from.text} ${from.half}`;
  }

  return `${day}, ${time}`;
}
