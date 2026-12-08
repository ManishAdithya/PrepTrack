import { test } from "node:test";
import assert from "node:assert/strict";
import { istDay, istStart, addDays, weekOf, rangeOf, compare, pct, daysBetween } from "../utils/analytics/time.js";

test("India-time day boundaries", () => {
  // 18:29 UTC is 23:59 IST the same day; 18:30 UTC is midnight IST the next day
  assert.equal(istDay(new Date("2026-12-01T18:29:59Z")), "2026-12-01");
  assert.equal(istDay(new Date("2026-12-01T18:30:00Z")), "2026-12-02");
  assert.equal(istStart("2026-12-02").toISOString(), "2026-12-01T18:30:00.000Z");
});

test("day arithmetic crosses months and years", () => {
  assert.equal(addDays("2026-11-30", 1), "2026-12-01");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(daysBetween("2026-11-28", "2026-12-08"), 10);
  assert.equal(weekOf("2026-12-06"), "2026-11-30"); // Sunday -> Monday before
  assert.equal(weekOf("2026-11-30"), "2026-11-30");
});

test("ranges and previous periods", () => {
  const now = new Date("2026-12-08T10:00:00Z"); // 15:30 IST
  const t = rangeOf("today", now);
  assert.equal(t.startDay, "2026-12-08");
  assert.equal(t.start.toISOString(), "2026-12-07T18:30:00.000Z");
  assert.equal(t.prev.end - t.prev.start, now - t.start); // same hours yesterday
  const w = rangeOf("7d", now);
  assert.equal(w.startDay, "2026-12-02");
  assert.equal(w.prev.startDay, "2026-11-25");
  assert.equal(w.prev.endDay, "2026-12-01");
  const a = rangeOf("all", now);
  assert.equal(a.startDay, "2026-11-28");
  assert.equal(a.prev, null);
  assert.equal(rangeOf("bogus", now).key, "7d");
});

test("comparisons and percentages never invent numbers", () => {
  assert.deepEqual(compare(10, 5), { value: 10, previous: 5, change: 100 });
  assert.deepEqual(compare(3, null), { value: 3, previous: null, change: null });
  assert.equal(compare(4, 0).change, null); // growth from zero is undefined, not infinite
  assert.equal(compare(0, 0).change, 0);
  assert.equal(pct(1, 0), null);
  assert.equal(pct(13, 21), 61.9);
});
