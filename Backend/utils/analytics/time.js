// Day arithmetic in India time (UTC+05:30, no daylight saving). Timestamps stay in UTC;
// only the day boundaries follow India time.
import { TZ, HISTORY } from "../../config/analytics.js";

export const DAY_MS = 86400000;
const IST_OFFSET_MS = 330 * 60000;

// "2026-12-01" for the India-time calendar day containing `d`
export const istDay = (d = new Date()) => new Date(d).toLocaleDateString("en-CA", { timeZone: TZ });

// The instant (UTC Date) at which an India-time day starts
export const istStart = (day) => new Date(Date.parse(`${day}T00:00:00.000Z`) - IST_OFFSET_MS);

// "2026-12-01" + 3 -> "2026-12-04"
export const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00.000Z`) + n * DAY_MS).toISOString().slice(0, 10);

// whole days from a to b ("2026-12-01", "2026-12-04" -> 3)
export const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS);

// Monday of the India-time week containing `day`
export const weekOf = (day) => {
  const dow = new Date(`${day}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  return addDays(day, -((dow + 6) % 7));
};

// Every day from `from` to `to`, both included
export function dayList(from, to) {
  const out = [];
  for (let d = from; d <= to && out.length < 2000; d = addDays(d, 1)) out.push(d);
  return out;
}

// Registration time of an account, read from its ObjectId (User has no createdAt)
export const createdAtOf = (id) => new Date(parseInt(String(id).slice(0, 8), 16) * 1000);

export const RANGES = ["today", "7d", "30d", "all"];

// The reporting window for a range key, plus the equally long window just before it.
// today: since India midnight (compared with the same hours yesterday)
// 7d / 30d: the last 7 / 30 India-time days including today
// all: since the soft launch (no comparison)
export function rangeOf(key, now = new Date()) {
  const k = RANGES.includes(key) ? key : "7d";
  const today = istDay(now);
  if (k === "all") {
    const startDay = HISTORY.launchDay < today ? HISTORY.launchDay : today;
    return { key: k, startDay, endDay: today, start: istStart(startDay), end: now, prev: null, days: daysBetween(startDay, today) + 1 };
  }
  const days = k === "today" ? 1 : k === "7d" ? 7 : 30;
  const startDay = addDays(today, -(days - 1));
  const start = istStart(startDay);
  const span = now - start;
  const prevStart = new Date(start - days * DAY_MS);
  // today: the same hours of yesterday; 7d / 30d: the whole previous 7 / 30 days
  const prevEnd = k === "today" ? new Date(prevStart.getTime() + span) : start;
  return {
    key: k,
    startDay,
    endDay: today,
    start,
    end: now,
    days,
    prev: { startDay: addDays(startDay, -days), endDay: addDays(startDay, -1), start: prevStart, end: prevEnd },
  };
}

// A window of whole India-time days, startDay..endDay (both included), shaped like rangeOf's result
// (key "custom"). It ends at `now` when endDay is today. The previous window is the same number of
// days just before it.
export function rangeFor(startDay, endDay, now = new Date()) {
  const today = istDay(now);
  const days = daysBetween(startDay, endDay) + 1;
  const start = istStart(startDay);
  const end = endDay >= today ? now : new Date(+istStart(addDays(endDay, 1)) - 1);
  const prevStartDay = addDays(startDay, -days);
  return {
    key: "custom",
    startDay,
    endDay,
    start,
    end,
    days,
    prev: { startDay: prevStartDay, endDay: addDays(startDay, -1), start: istStart(prevStartDay), end: start },
  };
}

// "2026-12-01" when `s` is a real calendar date written as YYYY-MM-DD, otherwise null
export function parseDay(s) {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const t = Date.parse(`${s}T00:00:00Z`);
  return Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== s ? null : s;
}

// { value, previous, change } with change in % (null when there is nothing to compare with)
export function compare(value, previous) {
  if (previous === null || previous === undefined) return { value, previous: null, change: null };
  if (value === null || value === undefined) return { value, previous, change: null };
  const change = previous === 0 ? (value === 0 ? 0 : null) : Math.round(((value - previous) / previous) * 1000) / 10;
  return { value, previous, change };
}

// Percentage with one decimal, or null when the denominator is 0 (shown as "Not enough data")
export const pct = (n, of) => (of ? Math.round((n / of) * 1000) / 10 : null);
