// The external owner report: every owner-dashboard number as versioned, machine-readable JSON, with
// nothing that identifies a student (no names, emails, roll numbers, IP addresses, device ids,
// message text or per-student histories).
//
// It reuses the owner dashboard's own calculations (buildOverview and the summary / adoption /
// retention / health data functions), so for the same window the report and the dashboard agree.
// It only reads: the one-time backfill, the forced metrics flush and the health-check row that the
// dashboard writes are skipped (readOnly).
import User from "../../models/User.js";
import Activity from "../../models/Activity.js";
import Material from "../../models/Material.js";
import Discussion from "../../models/Discussion.js";
import Notification from "../../models/Notification.js";
import FeatureFlag from "../../models/FeatureFlag.js";
import { openClasses, inClasses } from "../../config/community.js";
import { HISTORY, targetClassSize, MEANINGFUL_KINDS, RETENTION_DAYS, reactivationGapDays } from "../../config/analytics.js";
import { isPtEmoji } from "../../config/ptEmojis.js";
import { istDay, addDays, dayList, rangeOf, rangeFor, parseDay, compare, pct, createdAtOf, weekOf, daysBetween } from "../analytics/time.js";
import { buildOverview } from "../../controllers/ownerController.js";
import { summaryData, adoptionData, retentionData, healthData } from "../../controllers/ownerAnalyticsController.js";
import { teaserAnalytics, contributions } from "../../controllers/pyqLensController.js";
import { FEATURE_KEY, LAUNCH_AT } from "../../config/pyqLens.js";
import { resolveState } from "../pyqLens.js";
import { dayFactsRange, DAY_FACT_KEYS } from "./dayFacts.js";
import { vercelAnalytics } from "./vercel.js";

export const SCHEMA_VERSION = "1.0.0";
export const PERIODS = ["7d", "30d", "all"];
export const EARLIEST_DAY = "2025-01-01";
export const MAX_SPAN_DAYS = 400;

// The historical reference supplied by the owner. Not an analytics event and not reconstructed.
export const REFERENCE_BASELINE = {
  status: "manual_reference",
  note: "Supplied manually by the owner from the dashboard on that day. It is a reference point, not a recorded or reconstructed analytics event.",
  day: HISTORY.baseline.day,
  label: "30 November 2026 (Day 3 after the soft launch)",
  registered_students: HISTORY.baseline.registered,
  class_size: 50,
  class_adoption_pct: 42,
  daily_active_students: HISTORY.baseline.dau,
  weekly_active_students: HISTORY.baseline.wau,
  resource_uploads: HISTORY.baseline.uploads,
  subjects: HISTORY.baseline.subjects,
};

// ---------------------------------------------------------------------------------------------
// Metric helpers. Every metric is { value, status, ...context }: null (never 0) when unavailable.
export const STATUSES = ["available", "unavailable", "insufficient_data", "inferred", "partially_tracked"];
export function M(value, status, extra = {}) {
  const v = value === undefined ? null : value;
  const s = v === null ? (status && status !== "available" ? status : "unavailable") : status || "available";
  return { value: v, status: s, ...extra };
}
const C = (cmp, extra = {}) => M(cmp?.value ?? null, undefined, { previous: cmp?.previous ?? null, change_pct: cmp?.change ?? null, ...extra });
const round1 = (x) => (x == null ? null : Math.round(x * 10) / 10);

// Difference between two numbers. Rates (percentages) change in percentage points; counts in %.
// No percentage when the previous value is 0 (it would be infinite or misleading).
export function change(current, previous, { rate = false } = {}) {
  if (current == null || previous == null) return { current: current ?? null, previous: previous ?? null, absolute: null, percent: null, percentage_points: null, status: "unavailable" };
  const absolute = round1(current - previous);
  if (rate) return { current, previous, absolute, percent: null, percentage_points: absolute, status: "available" };
  const percent = previous === 0 ? null : round1(((current - previous) / previous) * 100);
  return { current, previous, absolute, percent, percentage_points: null, status: "available", ...(previous === 0 && current !== 0 ? { note: "Previous value was 0: percentage change is not defined." } : {}) };
}

// ---------------------------------------------------------------------------------------------
// Which window a request asks for. Exactly one of: period (7d, 30d, all), date, or from + to.
export function resolvePeriod(q = {}, now = new Date()) {
  const today = istDay(now);
  const has = (k) => q[k] !== undefined && q[k] !== "";
  const kinds = [has("period"), has("date"), has("from") || has("to")].filter(Boolean).length;
  if (kinds > 1) return { error: "Use only one of: period, date, or from and to." };
  if (has("period")) {
    if (!PERIODS.includes(q.period)) return { error: "period must be 7d, 30d or all." };
    return { r: rangeOf(q.period, now), label: q.period };
  }
  const checkDay = (name, s) => {
    const d = parseDay(s);
    if (!d) return { error: `${name} must be a date written as YYYY-MM-DD.` };
    if (d > today) return { error: `${name} is in the future (today is ${today} in India time).` };
    if (d < EARLIEST_DAY) return { error: `${name} is before ${EARLIEST_DAY}.` };
    return { d };
  };
  if (has("date")) {
    const { d, error } = checkDay("date", q.date);
    if (error) return { error };
    return d === today ? { r: rangeOf("today", now), label: "today" } : { r: rangeFor(d, d, now), label: "date" };
  }
  if (has("from") || has("to")) {
    if (!has("from") || !has("to")) return { error: "from and to must be given together." };
    const a = checkDay("from", q.from);
    if (a.error) return { error: a.error };
    const b = checkDay("to", q.to);
    if (b.error) return { error: b.error };
    if (a.d > b.d) return { error: "from must not be after to." };
    if (daysBetween(a.d, b.d) + 1 > MAX_SPAN_DAYS) return { error: `A window can be at most ${MAX_SPAN_DAYS} days.` };
    return { r: rangeFor(a.d, b.d, now), label: "custom" };
  }
  return { r: rangeOf("7d", now), label: "7d" };
}

const windowOf = (r) => ({ key: r.key, start_day: r.startDay, end_day: r.endDay, days: r.days ?? null, previous: r.prev ? { start_day: r.prev.startDay, end_day: r.prev.endDay } : null });
const countBy = (rows, fn) => rows.reduce((m, x) => ((m[fn(x)] = (m[fn(x)] || 0) + 1), m), {});

// ---------------------------------------------------------------------------------------------
// Figures the dashboard doesn't compute yet (forum reactions and emojis, material opens, upload
// windows, announcement readership spread). Aggregates only.
async function extras(r, now) {
  const today = istDay(now);
  const scope = inClasses(openClasses());
  const members = await User.find({ ...scope, isOwner: { $ne: true } }, { _id: 1 }).lean();
  const ids = members.map((u) => u._id);
  const isMember = new Set(ids.map(String));
  const from30 = addDays(today, -29);
  const actFrom = r.startDay < from30 ? r.startDay : from30;
  const [discussions, mats, acts, notes] = await Promise.all([
    Discussion.find(scope, { createdAt: 1, authorId: 1, byOwner: 1, reactions: 1, comments: 1 }).lean(),
    Material.find(scope, { createdAt: 1 }).lean(),
    Activity.find({ userId: { $in: ids }, day: { $gte: actFrom } }, { userId: 1, day: 1, "actions.open": 1 }).lean(),
    Notification.find(scope, { createdAt: 1, priority: 1, readBy: 1 }).lean(),
  ]);
  const inWin = (d, from, to) => d && istDay(d) >= from && istDay(d) <= to;
  const W = { today: [today, today], week: [addDays(today, -6), today], month: [from30, today], period: [r.startDay, r.endDay] };

  // ---- forum and reactions ----
  const threads = discussions.map((d) => ({ at: d.createdAt, by: d.authorId ? String(d.authorId) : null, admin: !!d.byOwner }));
  const replies = discussions.flatMap((d) => (d.comments || []).filter((c) => !c.removed).map((c) => ({ at: c.createdAt, by: c.authorId ? String(c.authorId) : null, admin: !!c.byOwner })));
  const reactions = [
    ...discussions.flatMap((d) => (d.reactions || []).map((x) => ({ ...x, on: "thread" }))),
    ...discussions.flatMap((d) => (d.comments || []).filter((c) => !c.removed).flatMap((c) => (c.reactions || []).map((x) => ({ ...x, on: "reply" })))),
  ].filter((x) => isMember.has(String(x.userId)));
  const count = (list, [a, b]) => list.filter((x) => inWin(x.at, a, b)).length;
  const posters = new Set([...threads, ...replies].filter((x) => x.by && isMember.has(x.by)).map((x) => x.by));
  const reactors = new Set(reactions.map((x) => String(x.userId)));
  const exclusive = reactions.filter((x) => isPtEmoji(x.emoji));
  const regular = reactions.filter((x) => !isPtEmoji(x.emoji));
  const top = (list, n) =>
    Object.entries(countBy(list, (x) => x.emoji))
      .sort((a, b) => b[1] - a[1])
      .slice(0, n)
      .map(([emoji, uses]) => ({ emoji, uses }));
  // first forum participation (thread, reply or reaction) per student
  const firstPart = new Map();
  const note = (id, at) => id && isMember.has(id) && at && (!firstPart.has(id) || at < firstPart.get(id)) && firstPart.set(id, at);
  for (const x of [...threads, ...replies]) note(x.by, x.at);
  for (const x of reactions) note(String(x.userId), x.at);
  const firstTimeIn = ([a, b]) => [...firstPart.values()].filter((at) => inWin(at, a, b)).length;
  const participantsIn = ([a, b]) => new Set([...threads, ...replies].filter((x) => x.by && isMember.has(x.by) && inWin(x.at, a, b)).map((x) => x.by)).size;

  const forum = {
    threadsIn: (w) => count(threads, W[w]),
    repliesIn: (w) => count(replies, W[w]),
    participantsIn: (w) => participantsIn(W[w]),
    studentThreads: threads.filter((t) => !t.admin).length,
    adminThreads: threads.filter((t) => t.admin).length,
    studentReplies: replies.filter((t) => !t.admin).length,
    adminReplies: replies.filter((t) => t.admin).length,
    reactions: {
      total: reactions.length,
      today: count(reactions, W.today),
      week: count(reactions, W.week),
      period: count(reactions, W.period),
      uniqueStudents: reactors.size,
      uniqueExclusive: new Set(exclusive.map((x) => String(x.userId))).size,
      exclusiveUses: exclusive.length,
      regularUses: regular.length,
      exclusiveById: Object.fromEntries(Object.entries(countBy(exclusive, (x) => x.emoji)).map(([k, v]) => [k.replace(/^:pt-|:$/g, ""), v])),
      topExclusive: top(exclusive, 5).map((x) => ({ ...x, emoji: x.emoji.replace(/^:pt-|:$/g, "") })),
      topRegular: top(regular, 5),
      onThreads: reactions.filter((x) => x.on === "thread").length,
      onReplies: reactions.filter((x) => x.on === "reply").length,
      reactOnly: [...reactors].filter((id) => !posters.has(id)).length,
    },
    firstTimeToday: firstTimeIn(W.today),
    firstTimeWeek: firstTimeIn(W.week),
    firstTimePeriod: firstTimeIn(W.period),
  };

  // ---- materials ----
  const actIn = ([a, b]) => acts.filter((x) => x.day >= a && x.day <= b);
  const opensIn = (w) => actIn(W[w]).reduce((t, x) => t + (x.actions?.open || 0), 0);
  const openersIn = (w) => new Set(actIn(W[w]).filter((x) => (x.actions?.open || 0) > 0).map((x) => String(x.userId))).size;
  const uploadsIn = (w) => mats.filter((m) => inWin(m.createdAt, ...W[w])).length;
  const uploadDays = dayList(addDays(today, -29), today).map((day) => ({ day, uploads: mats.filter((m) => istDay(m.createdAt) === day).length }));
  const weekly = new Map();
  for (const m of mats) {
    const w = weekOf(istDay(m.createdAt));
    weekly.set(w, (weekly.get(w) || 0) + 1);
  }
  const uploadWeeks = [...weekly].sort().map(([week, uploads]) => ({ week_start: week, uploads }));

  // ---- announcement readership (share of current members who opened each one in the bell) ----
  const readPcts = notes.map((n) => (ids.length ? Math.round(((n.readBy || []).filter((id) => isMember.has(String(id))).length / ids.length) * 100) : null)).filter((x) => x !== null);
  const bands = { "0-24": 0, "25-49": 0, "50-74": 0, "75-100": 0 };
  for (const p of readPcts) bands[p < 25 ? "0-24" : p < 50 ? "25-49" : p < 75 ? "50-74" : "75-100"]++;

  return {
    forum,
    materials: { opensIn, openersIn, uploadsIn, uploadDays, uploadWeeks, activitySince: actFrom },
    announcements: {
      newIn: (w) => notes.filter((n) => inWin(n.createdAt, ...W[w])).length,
      highPriorityIn: (w) => notes.filter((n) => n.priority && inWin(n.createdAt, ...W[w])).length,
      bands,
      median: readPcts.length ? [...readPcts].sort((a, b) => a - b)[Math.floor(readPcts.length / 2)] : null,
    },
    members: ids.length,
  };
}

// ---------------------------------------------------------------------------------------------
const cohortRow = (c) => ({
  cohort: c.cohort,
  size: c.size,
  checkpoints: Object.fromEntries(
    Object.entries(c.cells).map(([n, x]) => [
      `day_${n}`,
      x.exact == null
        ? { status: "insufficient_data", exact_pct: null, rolling_pct: null, eligible: x.eligible, available_on: x.availableOn || null }
        : { status: x.partial ? "partially_tracked" : "available", exact_pct: x.exact, rolling_pct: x.rolling, returned_exact: x.returnedExact, returned_rolling: x.returnedRolling, eligible: x.eligible, lower_bound: !!x.partial },
    ])
  ),
});
const overallRetention = (overall) =>
  Object.fromEntries(
    RETENTION_DAYS.map((n) => {
      const o = overall[n];
      if (!o || !o.eligible) return [`day_${n}`, { status: "insufficient_data", exact_pct: null, rolling_pct: null, numerator_exact: null, numerator_rolling: null, denominator: 0 }];
      return [`day_${n}`, { status: o.partial ? "partially_tracked" : "available", exact_pct: o.exact, rolling_pct: o.rolling, numerator_exact: o.returnedExact ?? null, numerator_rolling: o.returnedRolling ?? null, denominator: o.eligible, lower_bound: !!o.partial }];
    })
  );

// Day-to-day comparisons from day facts (the report's day vs the day before and vs a week before,
// 7-day averages, and the manual baseline). `today` is the comparison day: today's India date, or
// the window's last day when the report covers a past window. Keys keep their "today_" names for
// schema compatibility; `day` says which day they describe.
function historicalComparison(facts, { today, isToday = true, registered, adoptionPct, subjects, uploadsTotal, dau, wau }) {
  const byDay = new Map(facts.map((f) => [f.day, f]));
  const t = byDay.get(today);
  const y = byDay.get(addDays(today, -1));
  const w = byDay.get(addDays(today, -7));
  const keys = DAY_FACT_KEYS.filter((k) => !["api_p95_ms"].includes(k));
  const versus = (other) => (other ? Object.fromEntries(keys.map((k) => [k, change(t?.[k] ?? null, other[k] ?? null)])) : null);
  // 7-day moving average over the last 7 complete days
  const complete = dayList(addDays(today, -7), addDays(today, -1)).map((d) => byDay.get(d)).filter(Boolean);
  const avg = Object.fromEntries(
    keys.map((k) => {
      const vals = complete.map((f) => f[k]).filter((v) => v != null);
      return [k, vals.length === 7 ? round1(vals.reduce((a, b) => a + b, 0) / 7) : null];
    })
  );
  const b = REFERENCE_BASELINE;
  return {
    status: "available",
    day: today,
    compared_with: { previous_day: addDays(today, -1), same_day_last_week: addDays(today, -7) },
    note: isToday
      ? "Today's figures cover the day so far (India time); yesterday and earlier are full days."
      : `This report covers a past window, so the comparisons describe its last day, ${today} (a full India-time day), against the day before and the same weekday a week earlier. The manual baseline comparison uses current totals.`,
    today_vs_yesterday: versus(y),
    today_vs_same_day_last_week: versus(w),
    moving_average_7d: { window: { start_day: addDays(today, -7), end_day: addDays(today, -1) }, values: avg, status: complete.length === 7 ? "available" : "insufficient_data" },
    vs_reference_baseline: {
      baseline: b,
      registered_students: change(registered, b.registered_students),
      class_adoption_pct: change(adoptionPct, b.class_adoption_pct, { rate: true }),
      daily_active_students: change(dau, b.daily_active_students),
      weekly_active_students: change(wau, b.weekly_active_students),
      resource_uploads: change(uploadsTotal, b.resource_uploads),
      subjects: change(subjects, b.subjects),
    },
    history: facts,
  };
}

// ---------------------------------------------------------------------------------------------
// Build the report for a window from resolvePeriod. `compact` leaves out long history arrays (used
// for stored snapshots, which are themselves the history).
export async function buildOwnerReport({ r, label = r.key, now = new Date(), compact = false, source = "live" } = {}) {
  const t0 = Date.now();
  const today = istDay(now);
  const ro = { readOnly: true };
  // the day the day-to-day comparisons describe: today, or the last day of a past window
  const compareDay = r.endDay && r.endDay < today ? r.endDay : today;
  const factsFrom = addDays(compareDay, -14);
  const [ov, sm, ad, rt, rtDay, hl, x, facts, flag, teaser, vercel] = await Promise.all([
    buildOverview(now),
    summaryData(r, ro),
    adoptionData(r, ro),
    retentionData(r, { ...ro, cohort: "week" }),
    retentionData(r, { ...ro, cohort: "day" }),
    healthData(r, ro),
    extras(r, now),
    dayFactsRange(factsFrom, compareDay, { now }),
    FeatureFlag.findOne({ key: FEATURE_KEY }).lean(),
    teaserAnalytics(now),
    vercelAnalytics({ now }),
  ]);
  const pyqContrib = await contributions(teaser.firstDay);

  const classSize = targetClassSize();
  const registered = sm.registered.total;
  const crs = sm.registered.crs;
  const regDays = (await User.find({ ...inClasses(openClasses()), isOwner: { $ne: true } }, { _id: 1 }).lean()).map((u) => istDay(createdAtOf(u._id)));
  const regIn = (a, b) => regDays.filter((d) => d >= a && d <= b).length;
  const reg7 = regIn(addDays(today, -6), today);
  const regPrev7 = regIn(addDays(today, -13), addDays(today, -7));
  const regHistoryDays = dayList(HISTORY.launchDay < today ? HISTORY.launchDay : today, today);
  let cum = regDays.filter((d) => d < regHistoryDays[0]).length;
  const registrationHistory = regHistoryDays.map((day) => {
    const added = regDays.filter((d) => d === day).length;
    cum += added;
    return { day, registrations: added, registered_total: cum };
  });
  const coverage = facts.coverage;

  // ---- subjects ----
  const semRows = ov.subjectsBySemester || [];
  const allSubjects = semRows.flatMap((s) => s.subjects);
  const nowSubjects = semRows.find((s) => s.semester === ov.currentSemester)?.subjects || [];
  const withLive = (list) => list.filter((s) => s.live > 0).length;

  // ---- health without raw logs or error text ----
  const comp = Object.fromEntries(hl.components.map((c) => [c.key, { status: c.status, reason: c.key === "cron" ? "Daily scheduled database check" : c.reason }]));
  const suspicious = (hl.auth.suspicious || []).map((s) => ({ rule: s.rule, window: s.window, count: s.count }));

  const pwa = ad.pwa;
  const push = ad.push;
  const lensState = resolveState(flag, now);
  const ev = Object.fromEntries((teaser.events || []).map((e) => [e.event, e]));

  const report = {
    schema_version: SCHEMA_VERSION,
    metadata: {
      schema_version: SCHEMA_VERSION,
      generated_at: now.toISOString(),
      timezone: "Asia/Kolkata",
      source,
      period: label,
      window: windowOf(r),
      as_of_note:
        "Window metrics (new registrations, uploads, forum posts, notifications, requests in the period, period comparisons) follow the requested window. Point-in-time metrics (totals, DAU/WAU/MAU, retention, inactivity, PWA and subscription counts) describe the moment the report was generated. For past days, use /history (stored snapshots).",
      class_size: classSize,
      owner_excluded: true,
      statuses: { available: "Measured.", unavailable: "Not measured or not available (value is null).", insufficient_data: "Not enough eligible data yet (value is null).", inferred: "Estimated from indirect signals.", partially_tracked: "Measured, but tracking began part-way through the window: a lower bound." },
      privacy: "Aggregates only. No names, emails, roll numbers, IP addresses, device identifiers, message text or per-student histories.",
      generation_ms: null,
    },

    adoption: {
      status: "available",
      definitions: { registered: "Accounts in the open classes (CRs included, the owner never).", adoption_pct: "Registered students as a share of the configured class size (TARGET_CLASS_SIZE)." },
      metrics: {
        class_size: M(classSize, "available", { source: process.env.TARGET_CLASS_SIZE ? "TARGET_CLASS_SIZE" : "default" }),
        registered_students: M(registered),
        registered_regular_students: M(registered - crs),
        registered_crs: M(crs),
        unregistered_students: M(Math.max(0, classSize - registered)),
        class_adoption_pct: M(sm.registered.ofClassPct, undefined, { unit: "percent" }),
        new_registrations_today: M(regIn(today, today)),
        new_registrations_this_week: M(reg7, undefined, { window: "last 7 days incl. today" }),
        new_registrations_this_month: M(regIn(addDays(today, -29), today), undefined, { window: "last 30 days incl. today" }),
        new_registrations_in_period: C(sm.registered.newInRange),
        registration_growth_rate_7d: M(change(reg7, regPrev7).percent, regPrev7 === 0 ? "insufficient_data" : undefined, { unit: "percent", current_7d: reg7, previous_7d: regPrev7, note: "Registrations in the last 7 days vs the 7 days before. Null when the previous week had none." }),
      },
      history: registrationHistory,
    },

    engagement: {
      status: "available",
      definitions: {
        active: rt.definitions.active,
        meaningful: rt.definitions.meaningful,
        reactivated: rt.definitions.reactivated,
        windows: "Today = India-time day so far; this week = last 7 days incl. today; this month = last 30 days incl. today.",
      },
      metrics: {
        dau: M(sm.stickiness.dau),
        wau: M(sm.stickiness.wau),
        mau: M(sm.stickiness.mau),
        dau_wau_pct: M(sm.stickiness.dauWau, sm.stickiness.wau ? undefined : "insufficient_data", { unit: "percent" }),
        dau_mau_pct: M(sm.stickiness.dauMau, sm.stickiness.mau ? undefined : "insufficient_data", { unit: "percent" }),
        meaningful_today: M(rt.stickinessMeaningful.dau),
        meaningful_this_week: M(rt.stickinessMeaningful.wau),
        meaningful_this_month: M(rt.stickinessMeaningful.mau),
        active_in_period: C(rt.period.active),
        meaningful_in_period: C(rt.period.meaningful),
        newly_active_in_period: C(rt.period.newlyActive),
        returning_in_period: C(rt.period.returning),
        reactivated_in_period: C(rt.period.reactivated, { gap_days: reactivationGapDays() }),
        active_beyond_registration_day_in_period: C(rt.period.beyondRegistration),
        weekly_returning_rate_pct: M(rt.weeklyReturning.rate, rt.weeklyReturning.previousWeekActive ? undefined : "insufficient_data", { unit: "percent", numerator: rt.weeklyReturning.returned, denominator: rt.weeklyReturning.previousWeekActive }),
      },
      actions_last_30_days: { status: "available", kinds: ov.users.actions30, meaningful_kinds: MEANINGFUL_KINDS },
      frequency_last_30_days: { active_days: rt.frequency, meaningful_days: rt.frequencyMeaningful },
      history: rt.trend.map((d) => ({ day: d.day, active: d.active, newly_active: d.newStudents, returning: d.returning, meaningful: d.meaningful })),
    },

    retention: {
      status: rt.evidenceSince ? "available" : "insufficient_data",
      definitions: { exact: rt.definitions.exact, rolling: rt.definitions.rolling, eligibility: rt.definitions.eligibility, lower_bound: rt.definitions.partial },
      evidence_since: rt.evidenceSince,
      overall: overallRetention(rt.cohorts.overall),
      overall_meaningful: overallRetention(rt.cohortsMeaningful.overall),
      cohorts_by_week: rt.cohorts.cohorts.map(cohortRow),
      cohorts_by_day: rtDay.cohorts.cohorts.map(cohortRow),
      inactive: {
        never_active: M(rt.inactivity.never),
        inactive_3_plus_days: M(rt.inactivity[3]),
        inactive_7_plus_days: M(rt.inactivity[7]),
        inactive_14_plus_days: M(rt.inactivity[14]),
        inactive_30_plus_days: M(rt.inactivity[30]),
      },
    },

    resources: {
      status: "available",
      definitions: { opens: "Material opening events recorded in daily activity rows (kept 120 days).", coverage: "Current-semester subjects with at least one approved (live) resource." },
      metrics: {
        total_uploads: M(ov.content.total),
        approved: M(ov.content.byStatus.approved),
        pending: M(ov.content.byStatus.pending),
        rejected: M(ov.content.byStatus.rejected),
        reported_hidden: M(ov.content.byStatus.reported),
        needs_revision: M(ov.content.byStatus.revision),
        unique_contributors: M(ov.content.uploaders),
        uploads_today: M(x.materials.uploadsIn("today")),
        uploads_this_week: M(x.materials.uploadsIn("week")),
        uploads_this_month: M(x.materials.uploadsIn("month")),
        uploads_in_period: C(sm.uploads),
        material_opens_today: M(x.materials.opensIn("today")),
        material_opens_this_week: M(x.materials.opensIn("week")),
        material_opens_this_month: M(x.materials.opensIn("month")),
        material_opens_in_period: M(x.materials.opensIn("period"), r.startDay < addDays(today, -119) ? "partially_tracked" : undefined),
        students_opening_materials_this_week: M(x.materials.openersIn("week")),
        students_opening_materials_this_month: M(x.materials.openersIn("month")),
        helpful_votes: M(ov.content.helpful),
        resource_reports: M(ov.content.reports),
        oldest_pending_hours: M(ov.content.oldestPendingHours, undefined, { unit: "hours" }),
        total_subjects: M(allSubjects.length),
        current_semester: M(ov.currentSemester),
        current_semester_subjects: M(nowSubjects.length),
        subjects_with_resources: M(withLive(allSubjects)),
        subjects_without_resources: M(allSubjects.length - withLive(allSubjects)),
        current_semester_subjects_with_resources: M(withLive(nowSubjects)),
        current_semester_coverage_pct: M(pct(withLive(nowSubjects), nowSubjects.length), nowSubjects.length ? undefined : "insufficient_data", { unit: "percent" }),
      },
      breakdowns: { by_type: ov.content.byType, by_format: ov.content.byKind, approval_method: ov.content.approvedBy, link_hosts: ov.content.linkHosts },
      history: { daily: x.materials.uploadDays, weekly: x.materials.uploadWeeks },
    },

    forum: {
      status: "available",
      definitions: { participants: "Students who posted a thread or reply (reactions counted separately).", admin: "Posted by the site owner (shown as Admin).", categories: "Forum tags are free-form, so academic vs general categories are not tracked." },
      metrics: {
        total_threads: M(ov.forum.discussions),
        total_replies: M(ov.forum.comments),
        threads_today: M(x.forum.threadsIn("today")),
        replies_today: M(x.forum.repliesIn("today")),
        threads_this_week: M(x.forum.threadsIn("week")),
        replies_this_week: M(x.forum.repliesIn("week")),
        threads_this_month: M(x.forum.threadsIn("month")),
        replies_this_month: M(x.forum.repliesIn("month")),
        threads_in_period: C(sm.forumQuestions),
        replies_in_period: C(sm.forumReplies),
        unique_participants_all_time: M(ov.forum.people),
        unique_participants_in_period: M(x.forum.participantsIn("period")),
        unanswered_threads: M(ov.forum.unanswered),
        average_replies_per_thread: M(ov.forum.discussions ? ov.forum.avgReplies : null, ov.forum.discussions ? undefined : "insufficient_data"),
        student_threads: M(x.forum.studentThreads),
        admin_threads: M(x.forum.adminThreads),
        student_replies: M(x.forum.studentReplies),
        admin_replies: M(x.forum.adminReplies),
        first_time_participants_today: M(x.forum.firstTimeToday),
        first_time_participants_this_week: M(x.forum.firstTimeWeek),
        first_time_participants_in_period: M(x.forum.firstTimePeriod),
        academic_vs_general: M(null, "unavailable", { reason: "Not supported: tags are free-form." }),
      },
      reactions: {
        total: M(x.forum.reactions.total),
        today: M(x.forum.reactions.today),
        this_week: M(x.forum.reactions.week),
        in_period: M(x.forum.reactions.period),
        unique_students_reacting: M(x.forum.reactions.uniqueStudents),
        unique_students_using_exclusive_emojis: M(x.forum.reactions.uniqueExclusive),
        exclusive_emoji_uses: M(x.forum.reactions.exclusiveUses),
        regular_emoji_uses: M(x.forum.reactions.regularUses),
        on_threads: M(x.forum.reactions.onThreads),
        on_replies: M(x.forum.reactions.onReplies),
        students_reacting_without_posting: M(x.forum.reactions.reactOnly),
        exclusive_by_emoji: x.forum.reactions.exclusiveById,
        most_used_exclusive: x.forum.reactions.topExclusive,
        most_used_regular: x.forum.reactions.topRegular,
        note: "Current reactions (a reaction that was removed or swapped is not counted). Owner reactions excluded.",
      },
    },

    academic_activity: {
      status: "available",
      definitions: { readership: "Share of current class members who opened the announcement in the bell menu. Seeing it on the dashboard card or as a phone notification is not counted, so this undercounts reach." },
      metrics: {
        upcoming_exams_and_deadlines: M(ov.exams.upcoming),
        upcoming_within_7_days: M(ov.exams.thisWeek),
        completed_exams_and_deadlines: M(ov.exams.past),
        total_exams_and_deadlines: M(ov.exams.total),
        total_announcements: M(ov.announcements.total),
        new_announcements_today: M(x.announcements.newIn("today")),
        new_announcements_this_week: M(x.announcements.newIn("week")),
        new_announcements_in_period: M(x.announcements.newIn("period")),
        high_priority_announcements: M(ov.announcements.highPriority),
        high_priority_in_period: M(x.announcements.highPriorityIn("period")),
        average_readership_pct: M(ov.announcements.total ? ov.announcements.avgReadPct : null, ov.announcements.total ? undefined : "insufficient_data", { unit: "percent" }),
        median_readership_pct: M(x.announcements.median, undefined, { unit: "percent" }),
        cr_work_events_in_period: M(rt.cr.crWorkInRange),
        feedback_total: M(ov.feedback.total),
        feedback_in_period: C(sm.feedback),
        feedback_resolved: M(ov.feedback.byStatus.resolved || 0),
        feedback_unresolved: M((ov.feedback.byStatus.new || 0) + (ov.feedback.byStatus.seen || 0)),
        feedback_new_unread: M(ov.feedback.new),
      },
      readership_distribution: { status: "available", bands_pct: x.announcements.bands },
      exam_types: ov.exams.byType,
      upcoming: (ov.exams.next || []).map((e) => ({ subject: e.subject, type: e.type, date: new Date(e.date).toISOString(), day_ist: istDay(e.date) })),
      feedback_by_kind: ov.feedback.byKind,
    },

    pwa: {
      status: "available",
      definitions: {
        confirmed: "The browser reported the app was installed (appinstalled event).",
        inferred: "Seen running as an installed app (standalone display mode) without an install event.",
        legacy: "Recovered from old push-subscription device labels before install tracking existed: an estimate.",
        note: "Notification subscriptions are never treated as proof of installation.",
      },
      metrics: {
        students_with_app: M(pwa.uniqueStudents),
        confirmed_installation_students: M(pwa.confirmedStudents),
        inferred_only_students: M(pwa.inferredOnlyStudents, "inferred"),
        installed_devices: M(pwa.devices),
        confirmed_devices: M(pwa.confirmedDevices),
        inferred_devices: M(pwa.inferredDevices, "inferred"),
        legacy_estimate_devices: M(pwa.recoveredFromPushLabels, "inferred"),
        standalone_students_today: M(pwa.activeToday),
        standalone_students_this_week: M(pwa.activeThisWeek),
        standalone_students_this_month: M(null, "unavailable", { reason: "Not counted per student over 30 days; see app_student_days_30d." }),
        standalone_students_in_period: C(pwa.activeInRange),
        new_installations_today: M(pwa.newToday),
        new_installations_this_week: M(pwa.newThisWeek),
        new_installations_in_period: C(pwa.newInRange),
        adoption_registered_pct: M(pwa.adoptionRegisteredPct, undefined, { unit: "percent" }),
        adoption_class_pct: M(pwa.adoptionClassPct, undefined, { unit: "percent" }),
        app_student_days_30d: M(pwa.usage30.appDays),
        browser_only_student_days_30d: M(pwa.usage30.browserOnlyDays),
        devices_reporting: M(pwa.devicesReporting),
      },
      platforms: pwa.platforms,
      browsers: pwa.browsers,
      tracking_since: coverage.device_reports_since,
      history: pwa.series.map((d) => ({ day: d.day, students_with_app: d.total, new_students: d.added, standalone_students: d.activeStudents })),
    },

    notifications: {
      status: push.configured ? "available" : "unavailable",
      definitions: {
        accepted: "The push service (Google, Apple, Mozilla) accepted the message for delivery. That is not confirmed delivery to the device, and not proof it was read.",
        clicks: "Distinct devices that tapped the notification.",
        ctr: "Clicks as a share of accepted deliveries, for notifications that track clicks.",
      },
      metrics: {
        push_configured: M(push.configured),
        subscribed_students: M(push.uniqueStudents),
        active_device_subscriptions: M(push.devices),
        recently_verified_subscriptions: M(push.recentlyVerified, undefined, { window: "last 7 days" }),
        never_verified_subscriptions: M(push.neverVerified),
        new_subscriptions_today: M(push.newToday),
        new_subscriptions_this_week: M(push.newThisWeek),
        new_subscriptions_in_period: C(push.newInRange),
        expired_subscriptions: M(push.ended.expired),
        disabled_subscriptions: M((push.ended.unsubscribed || 0) + (push.ended.revoked || 0) + (push.ended.signed_out || 0), undefined, { parts: { unsubscribed: push.ended.unsubscribed, revoked: push.ended.revoked, signed_out: push.ended.signed_out } }),
        adoption_registered_pct: M(push.adoptionRegisteredPct, undefined, { unit: "percent" }),
        reach_class_pct: M(push.reachClassPct, undefined, { unit: "percent" }),
        notifications_sent_in_period: M(push.delivery.notifications),
        device_delivery_attempts: M(push.delivery.attempted),
        push_service_acceptances: M(push.delivery.accepted),
        acceptance_pct: M(push.delivery.acceptancePct, undefined, { unit: "percent" }),
        delivery_errors: M(push.delivery.failed),
        expired_on_delivery: M(push.delivery.expired),
        unanswered_deliveries: M(push.delivery.timedOut),
        clicks: M(push.delivery.clicks),
        click_through_rate_pct: M(push.delivery.ctrPct, push.delivery.ctrPct == null ? "insufficient_data" : undefined, { unit: "percent" }),
      },
      permission_distribution: push.permission,
      categories_in_period: push.byKind,
      previous_period: push.deliveryPrev,
      tracking_since: push.trackingSince,
      history: push.history,
    },

    technical_health: {
      status: hl.overall.status,
      definitions: {
        method: hl.monitoring.method,
        scheduled: hl.monitoring.scheduled,
        availability: "Request-based success rates are not guaranteed uptime.",
      },
      overall: hl.overall,
      components: comp,
      metrics: {
        total_requests: M(hl.app.requests),
        successful_requests: M(hl.app.successful),
        responses_4xx: M(hl.app.s4xx),
        responses_5xx: M(hl.app.s5xx),
        error_rate_5xx_pct: M(hl.app.rate5xxPct, undefined, { unit: "percent" }),
        error_rate_4xx_pct: M(hl.app.rate4xxPct, undefined, { unit: "percent" }),
        average_response_ms: M(hl.app.avgMs, undefined, { unit: "ms" }),
        p50_ms: M(hl.app.p50, undefined, { unit: "ms" }),
        p95_ms: M(hl.app.p95, undefined, { unit: "ms" }),
        p99_ms: M(hl.app.p99, undefined, { unit: "ms" }),
        student_facing_requests: M(hl.studentFacing.requests),
        student_facing_p95_ms: M(hl.studentFacing.p95, undefined, { unit: "ms" }),
        student_facing_5xx_pct: M(hl.studentFacing.rate5xxPct, undefined, { unit: "percent" }),
        database_connected: M(hl.database.connected),
        database_ping_ms: M(hl.database.pingMs, undefined, { unit: "ms" }),
        database_storage_mb: M(hl.database.storageMB, undefined, { unit: "MB", limit_mb: hl.database.limitMB }),
        database_storage_pct: M(hl.database.storagePct, undefined, { unit: "percent" }),
        failed_database_operations: M(hl.database.failedOperations),
        database_connection_errors: M(hl.database.connectionErrors),
        sign_ins: C(hl.auth.signIns),
        failed_sign_ins: C(hl.auth.failedSignIns),
        account_lockouts: C(hl.auth.lockouts),
        password_resets: C(hl.auth.passwordResets),
        unauthorized_requests: C(hl.auth.unauthorized),
        rate_limited_requests: C(hl.auth.rateLimited),
        browser_errors: M(hl.errors.frontend),
        server_errors_logged: M(hl.errors.total),
        scheduled_check_status: M(comp.cron?.status || null),
        last_successful_scheduled_check: M(hl.monitoring.lastScheduledCheck?.ok ? new Date(hl.monitoring.lastScheduledCheck.at).toISOString() : null),
      },
      errors_by_component: hl.errors.byComponent,
      suspicious_sign_in_patterns: suspicious,
      slowest_endpoints: hl.slowest.map((e) => ({ route: e.route, requests: e.requests, p50_ms: e.p50, p95_ms: e.p95, p99_ms: e.p99, avg_ms: e.avgMs })),
      history: hl.series,
    },

    intelligence: {
      status: "partially_tracked",
      note: "PrepTrack has no AI or analysis feature in production yet. PYQ Lens is announced (teaser) and its analysis is not part of PrepTrack: analysis metrics are unavailable rather than 0. No AI API is called, so there is no AI cost.",
      pyq_lens: {
        release: {
          state_for_students: lensState,
          released: !!flag?.released,
          launch_at: LAUNCH_AT.toISOString(),
          teaser_visible: flag ? flag.teaserVisible !== false : true,
          teaser_revealed: !!flag?.teaserRevealed,
        },
        metrics: {
          students_reached: M(teaser.reachedStudents),
          hint_viewers: M(ev.hint_impression?.unique ?? null),
          teaser_viewers: M(ev.teaser_impression?.unique ?? null),
          teaser_impressions: M(ev.teaser_impression?.total ?? null),
          video_plays: M(ev.video_play?.total ?? null),
          contribute_clicks: M(ev.contribute_click?.total ?? null),
          contribute_uploads: M(ev.contribute_upload?.total ?? null),
          feature_adoption_pct: M(pct(teaser.reachedStudents, registered), undefined, { unit: "percent", note: "Students who saw any PYQ Lens surface, of registered students." }),
          pyqs_submitted_all_time: M(pyqContrib.allTime),
          pyqs_submitted_since_teaser: M(pyqContrib.sinceTeaser),
          pyq_contributors_since_teaser: M(pyqContrib.contributorsSinceTeaser),
          unique_feature_users: M(null, "unavailable", { reason: "Not launched." }),
          analysis_requests: M(null, "unavailable", { reason: "Analysis is not part of PrepTrack yet." }),
          successful_analyses: M(null, "unavailable"),
          failed_analyses: M(null, "unavailable"),
          subjects_covered: M(null, "unavailable"),
          important_topic_usage: M(null, "unavailable"),
          repeated_question_usage: M(null, "unavailable"),
          revision_checklist_usage: M(null, "unavailable"),
          returning_feature_users: M(null, "unavailable"),
          average_analysis_latency_ms: M(null, "unavailable"),
          ai_api_usage: M(null, "unavailable", { reason: "No AI API is used." }),
          ai_api_cost: M(null, "unavailable", { reason: "No AI API is used." }),
        },
        first_event_day: teaser.firstDay,
        history: teaser.trend,
      },
    },

    vercel_analytics: vercel,

    historical_comparison: historicalComparison(facts.days, {
      today: compareDay,
      isToday: compareDay === today,
      registered,
      adoptionPct: sm.registered.ofClassPct,
      subjects: allSubjects.length,
      uploadsTotal: ov.content.total,
      dau: sm.stickiness.dau,
      wau: sm.stickiness.wau,
    }),

    data_quality: {
      tracking_coverage: coverage,
      retention_evidence_since: rt.evidenceSince,
      backfill: rt.backfill ? { version: rt.backfill.version ?? null, at: rt.backfill.at || null } : null,
      notes: [
        "Days follow India time (Asia/Kolkata). Vercel figures follow UTC days.",
        "Activity before daily activity rows began rests on sign-ins and content dates only: such figures are lower bounds (status partially_tracked).",
        "Request counts are buffered up to 15 s per server instance, so the latest minutes can be missing.",
        "Totals count records that still exist; deleted accounts and posts are not included.",
        "Daily activity rows are kept 120 days and hourly request metrics 90 days; daily snapshots keep the figures beyond that.",
        "Announcement readership counts opens in the bell menu only (undercounts reach).",
        "Material opens are counted per activity row; repeated opens of the same file on one day are counted each time.",
        ...(rt.backfill ? [] : ["The one-time recovery of activity history (run when the owner first opens the analytics dashboard) has not run yet: activity before daily tracking is missing until it does."]),
      ],
    },
  };
  if (compact) {
    for (const k of ["adoption", "engagement", "resources", "pwa", "notifications", "technical_health", "historical_comparison"]) delete report[k].history;
    delete report.intelligence.pyq_lens.history;
    delete report.retention.cohorts_by_day;
    if (report.vercel_analytics?.daily) report.vercel_analytics = { ...report.vercel_analytics, daily: undefined };
  }
  report.metadata.generation_ms = Date.now() - t0;
  return report;
}

export const _test = { extras, historicalComparison, compare };

