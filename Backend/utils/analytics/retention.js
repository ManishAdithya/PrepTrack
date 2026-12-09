// Pure calculations for student activity and cohort retention. No database access here, so every
// definition can be unit-tested (tests/retention.test.js).
//
// A student is { id, regDay, days: ["2026-12-01", ...], meaningfulDays: [...], role }
//   regDay         India-time day the account was created
//   days           India-time days the student was seen (opened the app, signed in, or acted)
//   meaningfulDays days with a meaningful academic action (config MEANINGFUL_KINDS)
import { RETENTION_DAYS, reactivationGapDays } from "../../config/analytics.js";
import { addDays, daysBetween, weekOf, dayList, pct } from "./time.js";

const sorted = (arr) => [...new Set(arr || [])].sort();

export function normalizeStudents(list) {
  return list.map((s) => ({ ...s, days: sorted(s.days), meaningfulDays: sorted(s.meaningfulDays) }));
}

const activeIn = (days, from, to) => days.some((d) => d >= from && d <= to);
const countIn = (days, from, to) => days.reduce((n, d) => n + (d >= from && d <= to ? 1 : 0), 0);

// Distinct students active on at least one day in [from, to]
export const activeCount = (students, from, to, field = "days") => students.filter((s) => activeIn(s[field], from, to)).length;

// DAU (today), WAU (last 7 days incl. today), MAU (last 30 days incl. today), and stickiness ratios
export function stickiness(students, today, field = "days") {
  const dau = activeCount(students, today, today, field);
  const wau = activeCount(students, addDays(today, -6), today, field);
  const mau = activeCount(students, addDays(today, -29), today, field);
  return { dau, wau, mau, dauWau: pct(dau, wau), dauMau: pct(dau, mau) };
}

// Who was active in a window, split by their history:
//   newlyActive  first ever active day falls inside the window
//   returning    active in the window and also active on some earlier day
//   reactivated  returning students whose last active day before the window is at least
//                REACTIVATION_GAP_DAYS before their first active day inside it
//   meaningful   did a meaningful academic action inside the window
export function periodBreakdown(students, from, to) {
  const gap = reactivationGapDays();
  let active = 0, newlyActive = 0, returning = 0, reactivated = 0, meaningful = 0, beyondRegistration = 0;
  for (const s of students) {
    const inWin = s.days.filter((d) => d >= from && d <= to);
    if (!inWin.length) continue;
    active++;
    if (activeIn(s.meaningfulDays, from, to)) meaningful++;
    if (inWin.some((d) => d !== s.regDay)) beyondRegistration++;
    const before = s.days.filter((d) => d < from);
    if (!before.length) newlyActive++;
    else {
      returning++;
      if (daysBetween(before[before.length - 1], inWin[0]) >= gap) reactivated++;
    }
  }
  return { active, newlyActive, returning, reactivated, meaningful, beyondRegistration };
}

// Of the students active in the 7 days before `today`'s week window, how many came back in it
export function weeklyReturningRate(students, today) {
  const curFrom = addDays(today, -6);
  const prevFrom = addDays(today, -13);
  const prevTo = addDays(today, -7);
  const prev = students.filter((s) => activeIn(s.days, prevFrom, prevTo));
  const back = prev.filter((s) => activeIn(s.days, curFrom, today));
  return { previousWeekActive: prev.length, returned: back.length, rate: pct(back.length, prev.length) };
}

// Day N retention for one student:
//   eligible  day N after registration has fully passed (regDay + N < today)
//   exact     active on exactly regDay + N
//   rolling   active on regDay + N or any later day
function dayN(s, n, today, field) {
  const target = addDays(s.regDay, n);
  if (target >= today) return { eligible: false };
  const days = s[field];
  return { eligible: true, target, exact: days.includes(target), rolling: days.some((d) => d >= target) };
}

// Cohort table. Cohorts are grouped by registration day or week (Monday). A cohort's Day N cell is
// shown only when every member has reached day N; otherwise it is null ("Not enough data").
// `evidenceSince`: first day for which daily activity rows exist. Cells whose target day falls
// before it rest on sign-in logs and content timestamps only, so they are flagged as lower bounds.
export function cohortTable(students, today, { groupBy = "week", field = "days", checkpoints = RETENTION_DAYS, evidenceSince = null } = {}) {
  const groups = new Map();
  for (const s of students) {
    if (!s.regDay || s.regDay > today) continue;
    const key = groupBy === "day" ? s.regDay : weekOf(s.regDay);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(s);
  }
  const cohorts = [...groups.keys()].sort().map((key) => {
    const members = groups.get(key);
    const cells = {};
    for (const n of checkpoints) {
      const results = members.map((s) => dayN(s, n, today, field));
      if (results.some((r) => !r.eligible)) {
        const lastReg = members.reduce((m, s) => (s.regDay > m ? s.regDay : m), "");
        cells[n] = { exact: null, rolling: null, eligible: results.filter((r) => r.eligible).length, availableOn: addDays(lastReg, n + 1) };
        continue;
      }
      const exact = results.filter((r) => r.exact).length;
      const rolling = results.filter((r) => r.rolling).length;
      const partial = !!evidenceSince && results.some((r) => r.target < evidenceSince);
      cells[n] = { exact: pct(exact, members.length), rolling: pct(rolling, members.length), returnedExact: exact, returnedRolling: rolling, eligible: members.length, partial };
    }
    return { cohort: key, size: members.length, cells };
  });

  // Overall Day N across every student who has reached day N (weighted by student, not by cohort)
  const overall = {};
  for (const n of checkpoints) {
    const results = students.filter((s) => s.regDay && s.regDay <= today).map((s) => dayN(s, n, today, field)).filter((r) => r.eligible);
    const exact = results.filter((r) => r.exact).length;
    const rolling = results.filter((r) => r.rolling).length;
    overall[n] = {
      eligible: results.length,
      exact: pct(exact, results.length),
      rolling: pct(rolling, results.length),
      returnedExact: exact,
      returnedRolling: rolling,
      partial: !!evidenceSince && results.some((r) => r.target < evidenceSince),
    };
  }
  return { groupBy, field, cohorts, overall };
}

// Daily active students over [from, to], split into new (first ever active day) and returning,
// with the number who did a meaningful action
export function dailyTrend(students, from, to) {
  const days = dayList(from, to);
  const idx = new Map(days.map((d, i) => [d, i]));
  const out = days.map((day) => ({ day, active: 0, newStudents: 0, returning: 0, meaningful: 0 }));
  for (const s of students) {
    const first = s.days[0];
    for (const d of s.days) {
      const i = idx.get(d);
      if (i === undefined) continue;
      out[i].active++;
      if (d === first) out[i].newStudents++;
      else out[i].returning++;
    }
    for (const d of s.meaningfulDays) {
      const i = idx.get(d);
      if (i !== undefined) out[i].meaningful++;
    }
  }
  return out;
}

// How many days each student was active in the last 30 days (incl. today)
export const FREQUENCY_BUCKETS = [
  { key: "0", label: "0 days", min: 0, max: 0 },
  { key: "1", label: "1 day", min: 1, max: 1 },
  { key: "2-3", label: "2–3 days", min: 2, max: 3 },
  { key: "4-7", label: "4–7 days", min: 4, max: 7 },
  { key: "8-14", label: "8–14 days", min: 8, max: 14 },
  { key: "15+", label: "15+ days", min: 15, max: Infinity },
];
export function frequencyDistribution(students, today, field = "days") {
  const from = addDays(today, -29);
  const counts = FREQUENCY_BUCKETS.map((b) => ({ key: b.key, label: b.label, students: 0 }));
  for (const s of students) {
    const n = countIn(s[field], from, today);
    const i = FREQUENCY_BUCKETS.findIndex((b) => n >= b.min && n <= b.max);
    counts[i].students++;
  }
  return counts;
}

// Students whose last activity is at least N days ago (never-active students counted apart)
export function inactivity(students, today, thresholds = [3, 7, 14, 30]) {
  const out = { never: 0 };
  for (const t of thresholds) out[t] = 0;
  for (const s of students) {
    const last = s.days[s.days.length - 1];
    if (!last) {
      out.never++;
      continue;
    }
    const gap = daysBetween(last, today);
    for (const t of thresholds) if (gap >= t) out[t]++;
  }
  return out;
}

// Per-student lifetime figures for the roster
export function studentSummary(s, today) {
  const last = s.days[s.days.length - 1] || null;
  return {
    firstActiveDay: s.days[0] || null,
    lastActiveDay: last,
    activeDays: s.days.length,
    meaningfulDays: s.meaningfulDays.length,
    daysSinceActive: last ? daysBetween(last, today) : null,
  };
}
