import { test } from "node:test";
import assert from "node:assert/strict";
import * as R from "../utils/analytics/retention.js";

const S = (id, regDay, days, meaningfulDays = [], role = "student") => ({ id, regDay, days, meaningfulDays, role });

test("Day N exact vs rolling retention, with eligibility", () => {
  const today = "2026-12-10";
  const students = R.normalizeStudents([
    S("a", "2026-12-01", ["2026-12-01", "2026-12-02", "2026-12-08"]), // back on day 1 and day 7
    S("b", "2026-12-01", ["2026-12-01", "2026-12-05"]), // back on day 4 only
    S("c", "2026-12-01", []), // registered, never seen
  ]);
  const t = R.cohortTable(students, today, { groupBy: "day" });
  const c = t.cohorts[0];
  assert.equal(c.size, 3);
  assert.equal(c.cells[1].exact, 33.3); // a
  assert.equal(c.cells[1].rolling, 66.7); // a, b
  assert.equal(c.cells[3].exact, 0);
  assert.equal(c.cells[3].rolling, 66.7);
  assert.equal(c.cells[7].exact, 33.3);
  // day 14 not reached yet (12-15 is in the future): not enough data, not 0%
  assert.equal(c.cells[14].exact, null);
  assert.equal(c.cells[14].availableOn, "2026-12-16");
  assert.equal(t.overall[30].eligible, 0);
  assert.equal(t.overall[30].exact, null);
});

test("a cohort is shown only when every member reached day N", () => {
  const students = R.normalizeStudents([S("a", "2026-12-01", ["2026-12-02"]), S("b", "2026-12-06", ["2026-12-07"])]);
  // same week cohort (Mon 30 Nov): b registered 12-06, day 3 = 12-09 which is today -> not complete
  const t = R.cohortTable(students, "2026-12-09", { groupBy: "week" });
  assert.equal(t.cohorts.length, 1);
  assert.equal(t.cohorts[0].cells[1].exact, 100);
  assert.equal(t.cohorts[0].cells[3].exact, null);
  // overall still uses the students who are eligible
  assert.equal(t.overall[3].eligible, 1);
});

test("cells before activity tracking began are flagged as lower bounds", () => {
  const students = R.normalizeStudents([S("a", "2026-11-28", ["2026-11-28", "2026-11-29"])]);
  const t = R.cohortTable(students, "2026-12-20", { groupBy: "day", evidenceSince: "2026-12-01" });
  assert.equal(t.cohorts[0].cells[1].partial, true);
  assert.equal(t.cohorts[0].cells[7].partial, false);
});

test("meaningful retention uses meaningful days only", () => {
  const students = R.normalizeStudents([S("a", "2026-12-01", ["2026-12-01", "2026-12-02"], ["2026-12-03"])]);
  const t = R.cohortTable(students, "2026-12-10", { groupBy: "day", field: "meaningfulDays" });
  assert.equal(t.cohorts[0].cells[1].exact, 0);
  assert.equal(t.cohorts[0].cells[1].rolling, 100);
});

test("DAU / WAU / MAU and stickiness", () => {
  const today = "2026-12-10";
  const students = R.normalizeStudents([
    S("a", "2026-11-01", ["2026-12-10"]),
    S("b", "2026-11-01", ["2026-12-05"]),
    S("c", "2026-11-01", ["2026-11-20"]),
    S("d", "2026-11-01", ["2026-10-01"]),
  ]);
  assert.deepEqual(R.stickiness(students, today), { dau: 1, wau: 2, mau: 3, dauWau: 50, dauMau: 33.3 });
  assert.deepEqual(R.stickiness([], today), { dau: 0, wau: 0, mau: 0, dauWau: null, dauMau: null });
});

test("new, returning and reactivated students", () => {
  const students = R.normalizeStudents([
    S("new", "2026-12-08", ["2026-12-08"]),
    S("ret", "2026-11-01", ["2026-12-01", "2026-12-09"]),
    S("react", "2026-11-01", ["2026-11-01", "2026-12-09"]), // 38-day gap
    S("gone", "2026-11-01", ["2026-11-02"]),
  ]);
  const b = R.periodBreakdown(students, "2026-12-04", "2026-12-10");
  assert.equal(b.active, 3);
  assert.equal(b.newlyActive, 1);
  assert.equal(b.returning, 2);
  assert.equal(b.reactivated, 1);
  // registration-day-only activity is not "beyond registration"
  assert.equal(b.beyondRegistration, 2);
});

test("weekly returning rate", () => {
  const students = R.normalizeStudents([S("a", "2026-11-01", ["2026-12-01", "2026-12-09"]), S("b", "2026-11-01", ["2026-12-02"])]);
  assert.deepEqual(R.weeklyReturningRate(students, "2026-12-10"), { previousWeekActive: 2, returned: 1, rate: 50 });
  assert.equal(R.weeklyReturningRate([], "2026-12-10").rate, null);
});

test("frequency, inactivity and daily trend", () => {
  const today = "2026-12-10";
  const students = R.normalizeStudents([
    S("a", "2026-12-01", ["2026-12-01", "2026-12-02", "2026-12-10"], ["2026-12-02"]),
    S("b", "2026-12-01", ["2026-12-01"]),
    S("c", "2026-12-01", []),
  ]);
  const f = Object.fromEntries(R.frequencyDistribution(students, today).map((x) => [x.key, x.students]));
  assert.equal(f["0"], 1);
  assert.equal(f["1"], 1);
  assert.equal(f["2-3"], 1);
  const inact = R.inactivity(students, today);
  assert.deepEqual(inact, { never: 1, 3: 1, 7: 1, 14: 0, 30: 0 });
  const trend = R.dailyTrend(students, "2026-12-01", "2026-12-02");
  assert.deepEqual(trend[0], { day: "2026-12-01", active: 2, newStudents: 2, returning: 0, meaningful: 0 });
  assert.deepEqual(trend[1], { day: "2026-12-02", active: 1, newStudents: 0, returning: 1, meaningful: 1 });
});

test("duplicate days never double count", () => {
  const [s] = R.normalizeStudents([S("a", "2026-12-01", ["2026-12-02", "2026-12-02", "2026-12-01"])]);
  assert.deepEqual(s.days, ["2026-12-01", "2026-12-02"]);
});

test("empty database gives no-data answers", () => {
  const t = R.cohortTable([], "2026-12-10");
  assert.deepEqual(t.cohorts, []);
  for (const n of [1, 3, 7, 14, 30]) assert.equal(t.overall[n].exact, null);
});
