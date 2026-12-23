import mongoose from "mongoose";
import User from "../models/User.js";
import Activity from "../models/Activity.js";
import Material from "../models/Material.js";
import Discussion from "../models/Discussion.js";
import Feedback from "../models/Feedback.js";
import Subject from "../models/Subject.js";
import Notification from "../models/Notification.js";
import SecurityLog from "../models/SecurityLog.js";
import PushSubscription from "../models/PushSubscription.js";
import PushDispatch from "../models/PushDispatch.js";
import PushClick from "../models/PushClick.js";
import AnalyticsDevice from "../models/AnalyticsDevice.js";
import StudentEngagement from "../models/StudentEngagement.js";
import MetricBucket from "../models/MetricBucket.js";
import AppError from "../models/AppError.js";
import HealthCheck from "../models/HealthCheck.js";
import HealthDaily from "../models/HealthDaily.js";
import AnalyticsMeta from "../models/AnalyticsMeta.js";
import { openClasses, inClasses } from "../config/community.js";
import { HISTORY, RETENTION_DAYS, DB_LIMIT_MB, MEANINGFUL_KINDS, targetClassSize, healthThresholds, suspiciousThresholds, reactivationGapDays } from "../config/analytics.js";
import { istDay, addDays, dayList, rangeOf, compare, pct, createdAtOf, DAY_MS } from "../utils/analytics/time.js";
import * as R from "../utils/analytics/retention.js";
import { percentileFromHist, mergeHist, LATENCY_BOUNDS, flushMetrics } from "../utils/analytics/metrics.js";
import { statusFor, worst, overallStatus, suspiciousActivity } from "../utils/analytics/health.js";
import { ensureBackfill, backfillAnalytics } from "../utils/analytics/engagement.js";
import { pushEnabled } from "../utils/push.js";

// Owner analytics (owner accounts only; see routes/ownerRoutes.js). Every student number leaves the
// owner out and includes the CRs; CR-only figures are reported separately. Days follow India time.

const ENDED = ["unsubscribed", "signed_out", "expired", "revoked"];
const isActiveSub = (s) => !ENDED.includes(s.status);

// Class members (CRs included, the owner never)
async function loadMembers() {
  return User.find({ ...inClasses(openClasses()), isOwner: { $ne: true } }, { _id: 1, role: 1 }).lean();
}

// Members with their lifetime active days (models/StudentEngagement.js)
async function loadStudents() {
  const users = await loadMembers();
  const eng = await StudentEngagement.find({ userId: { $in: users.map((u) => u._id) } }, { userId: 1, days: 1, meaningfulDays: 1 }).lean();
  const byId = new Map(eng.map((e) => [String(e.userId), e]));
  return R.normalizeStudents(
    users.map((u) => {
      const e = byId.get(String(u._id));
      return { id: String(u._id), role: u.role, regDay: istDay(createdAtOf(u._id)), days: e?.days || [], meaningfulDays: e?.meaningfulDays || [] };
    })
  );
}

const fail = (res, where) => (err) => {
  console.error(`Owner analytics error (${where}):`, err);
  res.status(500).json({ message: "Couldn't load these analytics right now." });
};

const inRange = (d, r) => d && d >= r.start && d <= r.end;
const inPrev = (d, r) => r.prev && d && d >= r.prev.start && d < r.prev.end;
const countBy = (rows, fn) => rows.reduce((m, x) => {
  const k = fn(x);
  m[k] = (m[k] || 0) + 1;
  return m;
}, {});

// The days shown in a chart for a range (today and 7d still show 14 days so there is a trend)
function chartDays(r) {
  const today = istDay();
  if (r.key === "all") return dayList(r.startDay, today);
  const n = Math.max(r.days, 14);
  return dayList(addDays(today, -(n - 1)), today);
}

function cumulativeByDay(days, firstDays) {
  const sorted = [...firstDays].sort();
  let i = 0;
  let total = 0;
  return days.map((day) => {
    let added = 0;
    while (i < sorted.length && sorted[i] <= day) {
      if (sorted[i] === day) added++;
      total++;
      i++;
    }
    return { day, total, added };
  });
}

const meta = (r) => ({
  generatedAt: new Date(),
  range: { key: r.key, startDay: r.startDay, endDay: r.endDay, previous: r.prev ? { startDay: r.prev.startDay, endDay: r.prev.endDay } : null },
  timezone: "Asia/Kolkata",
});

// ---------------------------------------------------------------------------------------------
// GET /api/owner/analytics/summary?range= — headline numbers with previous-period comparisons
// The data functions below take a reporting window (utils/analytics/time.js rangeOf / rangeFor) and
// return plain objects; the owner dashboard routes and the external owner report (utils/reporting)
// both use them, so the two always agree. `readOnly` (the external report) skips the one-time
// backfill, the forced metrics flush and saving a health-check row.
export async function summaryData(r, { readOnly = false } = {}) {
  {
    if (!readOnly) await ensureBackfill();
    const scope = inClasses(openClasses());
    const students = await loadStudents();
    const ids = students.map((s) => new mongoose.Types.ObjectId(s.id));
    const today = istDay();
    const regInRange = students.filter((s) => s.regDay >= r.startDay && s.regDay <= r.endDay).length;
    const regInPrev = r.prev ? students.filter((s) => s.regDay >= r.prev.startDay && s.regDay <= r.prev.endDay).length : null;
    const cur = R.periodBreakdown(students, r.startDay, r.endDay);
    const prev = r.prev ? R.periodBreakdown(students, r.prev.startDay, r.prev.endDay) : null;
    const windowFilter = (field) => ({ [field]: { $gte: r.prev?.start || r.start, $lte: r.end } });

    const [materials, uploadsTotal, discussions, feedback, subjects, devices, subs] = await Promise.all([
      Material.find({ ...scope, ...windowFilter("createdAt") }, { createdAt: 1 }).lean(),
      Material.countDocuments(scope), // all uploads ever, same scope as the overview's content total
      Discussion.find({ ...scope }, { createdAt: 1, "comments.createdAt": 1, "comments.removed": 1 }).lean(),
      Feedback.find({ userId: { $in: ids }, ...windowFilter("createdAt") }, { createdAt: 1 }).lean(),
      Subject.countDocuments(scope),
      AnalyticsDevice.find({ userId: { $in: ids }, "install.firstDetectedAt": { $exists: true } }, { userId: 1 }).lean(),
      PushSubscription.find({ userId: { $in: ids }, isOwner: { $ne: true } }, { userId: 1, status: 1 }).lean(),
    ]);
    const posts = discussions.map((d) => d.createdAt);
    const replies = discussions.flatMap((d) => (d.comments || []).filter((c) => !c.removed).map((c) => c.createdAt));
    const n = (dates, inside) => dates.filter((d) => inside(new Date(d), r)).length;
    const both = (dates) => compare(n(dates, inRange), r.prev ? n(dates, inPrev) : null);
    const uploadDates = materials.map((m) => m.createdAt);
    const feedbackDates = feedback.map((f) => f.createdAt);

    return {
      ...meta(r),
      targetClassSize: targetClassSize(),
      baseline: HISTORY.baseline,
      launch: { deployed: HISTORY.launchDay, semesterStart: HISTORY.semesterStartDay },
      registered: { total: students.length, crs: students.filter((s) => s.role === "admin").length, ofClassPct: pct(students.length, targetClassSize()), newInRange: compare(regInRange, regInPrev) },
      active: compare(cur.active, prev?.active ?? null),
      meaningful: compare(cur.meaningful, prev?.meaningful ?? null),
      returning: compare(cur.returning, prev?.returning ?? null),
      newlyActive: compare(cur.newlyActive, prev?.newlyActive ?? null),
      stickiness: R.stickiness(students, today),
      uploads: both(uploadDates),
      uploadsTotal,
      forumQuestions: both(posts),
      forumReplies: both(replies),
      feedback: both(feedbackDates),
      subjects,
      pwaStudents: new Set(devices.map((d) => String(d.userId))).size,
      pushStudents: new Set(subs.filter(isActiveSub).map((s) => String(s.userId))).size,
      trend: R.dailyTrend(students, chartDays(r)[0], today),
    };
  }
}

export const getSummary = async (req, res) => {
  try {
    res.json(await summaryData(rangeOf(req.query.range)));
  } catch (err) {
    fail(res, "summary")(err);
  }
};

// ---------------------------------------------------------------------------------------------
// GET /api/owner/analytics/adoption?range= — PWA installations and push notifications
export async function adoptionData(r, { readOnly = false } = {}) {
  {
    if (!readOnly) await ensureBackfill();
    const now = new Date();
    const today = istDay(now);
    const week = rangeOf("7d", now);
    const users = await loadMembers();
    const ids = users.map((u) => u._id);
    const registered = users.length;
    const classSize = targetClassSize();
    const days = chartDays(r);

    const [devices, pwaRows, subs, dispatches, clicksInRange, firstDispatch] = await Promise.all([
      AnalyticsDevice.find({ userId: { $in: ids } }, { userId: 1, platform: 1, browser: 1, install: 1, push: 1, lastSeenAt: 1, legacy: 1, swRegistered: 1 }).lean(),
      Activity.find({ userId: { $in: ids }, day: { $gte: addDays(today, -Math.max(29, days.length - 1)) } }, { userId: 1, day: 1, pwa: 1 }).lean(),
      // never the endpoint or keys: only what the analytics need
      PushSubscription.find({ userId: { $in: ids }, isOwner: { $ne: true } }, { userId: 1, status: 1, createdAt: 1, firstSubscribedAt: 1, lastVerifiedAt: 1, endedAt: 1, failures: 1, device: 1 }).lean(),
      PushDispatch.find({ at: { $gte: new Date(Math.min(+(r.prev?.start || r.start), Date.parse(`${days[0]}T00:00:00+05:30`))) }, audience: { $ne: "owner" } }).lean(),
      PushClick.countDocuments({ at: { $gte: r.start, $lte: r.end }, userId: { $in: ids } }),
      PushDispatch.findOne({}, { at: 1 }).sort({ at: 1 }).lean(),
    ]);

    // ---- PWA ----
    const installed = devices.filter((d) => d.install?.firstDetectedAt);
    const studentsOf = (list) => new Set(list.map((d) => String(d.userId)));
    const pwaStudents = studentsOf(installed);
    const confirmedStudents = studentsOf(installed.filter((d) => d.install?.confirmedAt));
    const firstInstallDay = new Map(); // student -> first detection day
    for (const d of installed) {
      const k = String(d.userId);
      const day = istDay(d.install.firstDetectedAt);
      if (!firstInstallDay.has(k) || day < firstInstallDay.get(k)) firstInstallDay.set(k, day);
    }
    const installsIn = (from, to) => installed.filter((d) => d.install.firstDetectedAt >= from && d.install.firstDetectedAt <= to).length;
    const pwaDays = pwaRows.filter((a) => a.pwa);
    const pwaActiveIn = (from, to) => new Set(pwaDays.filter((a) => a.day >= from && a.day <= to).map((a) => String(a.userId))).size;
    const last30 = pwaRows.filter((a) => a.day >= addDays(today, -29));
    const lastStandalone = installed.reduce((m, d) => (d.install?.lastStandaloneAt && (!m || d.install.lastStandaloneAt > m) ? d.install.lastStandaloneAt : m), null);
    const pwaSeries = cumulativeByDay(days, [...firstInstallDay.values()]).map((x) => ({
      ...x,
      activeStudents: new Set(pwaDays.filter((a) => a.day === x.day).map((a) => String(a.userId))).size,
    }));

    const pwa = {
      uniqueStudents: pwaStudents.size,
      confirmedStudents: confirmedStudents.size,
      inferredOnlyStudents: [...pwaStudents].filter((id) => !confirmedStudents.has(id)).length,
      devices: installed.length,
      confirmedDevices: installed.filter((d) => d.install?.confirmedAt).length,
      inferredDevices: installed.filter((d) => !d.install?.confirmedAt).length,
      recoveredFromPushLabels: installed.filter((d) => d.legacy).length,
      adoptionRegisteredPct: pct(pwaStudents.size, registered),
      adoptionClassPct: pct(pwaStudents.size, classSize),
      newToday: installsIn(rangeOf("today", now).start, now),
      newThisWeek: installsIn(week.start, now),
      newInRange: compare(installsIn(r.start, r.end), r.prev ? installsIn(r.prev.start, r.prev.end) : null),
      activeToday: pwaActiveIn(today, today),
      activeThisWeek: pwaActiveIn(addDays(today, -6), today),
      activeInRange: compare(pwaActiveIn(r.startDay, r.endDay), r.prev ? pwaActiveIn(r.prev.startDay, r.prev.endDay) : null),
      platforms: { android: 0, ios: 0, desktop: 0, other: 0, ...countBy(installed, (d) => d.platform || "other") },
      browsers: countBy(installed, (d) => d.browser || "Other"),
      // student-days in the last 30 days: opened the installed app vs. only the browser
      usage30: { appDays: last30.filter((a) => a.pwa).length, browserOnlyDays: last30.filter((a) => !a.pwa).length },
      lastActivityAt: lastStandalone,
      devicesReporting: devices.filter((d) => !d.legacy).length,
      series: pwaSeries,
    };

    // ---- notifications ----
    const active = subs.filter(isActiveSub);
    const firstSub = (s) => s.firstSubscribedAt || s.createdAt;
    const subStudents = studentsOf(active);
    const firstSubDay = new Map();
    for (const s of subs) {
      const k = String(s.userId);
      const day = istDay(firstSub(s));
      if (!firstSubDay.has(k) || day < firstSubDay.get(k)) firstSubDay.set(k, day);
    }
    const newSubsIn = (from, to) => subs.filter((s) => firstSub(s) >= from && firstSub(s) <= to).length;
    const endedIn = (status, from, to) => subs.filter((s) => s.status === status && s.endedAt && s.endedAt >= from && s.endedAt <= to).length;
    const realDevices = devices.filter((d) => !d.legacy);
    const permission = { granted: 0, denied: 0, default: 0, unsupported: 0, unknown: 0, ...countBy(realDevices, (d) => d.push?.permission || "unknown") };
    const subsWithoutDevice = active.filter((s) => !realDevices.some((d) => String(d.push?.subscriptionId) === String(s._id))).length;

    const sum = (list, k) => list.reduce((t, x) => t + (x[k] || 0), 0);
    const inR = dispatches.filter((d) => inRange(d.at, r));
    const inP = r.prev ? dispatches.filter((d) => inPrev(d.at, r)) : null;
    const deliveryStats = (list) => {
      const attempted = sum(list, "attempted");
      const accepted = sum(list, "accepted");
      const failed = sum(list, "failed");
      const expired = sum(list, "expired");
      const timedOut = sum(list, "timedOut");
      const tracked = list.filter((d) => d.clickTracked !== false);
      const clicks = sum(tracked, "clicks");
      const trackedAccepted = sum(tracked, "accepted");
      return {
        notifications: list.length,
        attempted,
        accepted,
        failed,
        expired,
        timedOut,
        acceptancePct: pct(accepted, attempted),
        failurePct: pct(failed + expired, attempted),
        clicks,
        ctrPct: pct(clicks, trackedAccepted),
      };
    };
    const cur = deliveryStats(inR);
    const prevStats = inP ? deliveryStats(inP) : null;
    const history = days.map((day) => {
      const list = dispatches.filter((d) => istDay(d.at) === day);
      return { day, notifications: list.length, attempted: sum(list, "attempted"), accepted: sum(list, "accepted"), clicks: sum(list, "clicks") };
    });
    const subGrowth = cumulativeByDay(days, [...firstSubDay.values()]).map((x) => ({
      ...x,
      newDevices: subs.filter((s) => istDay(firstSub(s)) === x.day).length,
    }));

    const push = {
      configured: pushEnabled(),
      uniqueStudents: subStudents.size,
      devices: active.length,
      recentlyVerified: active.filter((s) => s.lastVerifiedAt && now - s.lastVerifiedAt <= 7 * DAY_MS).length,
      neverVerified: active.filter((s) => !s.lastVerifiedAt).length,
      permission,
      permissionStudentsGranted: studentsOf(realDevices.filter((d) => d.push?.permission === "granted")).size,
      subscriptionsWithoutDeviceReport: subsWithoutDevice,
      adoptionRegisteredPct: pct(subStudents.size, registered),
      reachClassPct: pct(subStudents.size, classSize),
      newToday: newSubsIn(rangeOf("today", now).start, now),
      newThisWeek: newSubsIn(week.start, now),
      newInRange: compare(newSubsIn(r.start, r.end), r.prev ? newSubsIn(r.prev.start, r.prev.end) : null),
      ended: Object.fromEntries(ENDED.map((s) => [s, subs.filter((x) => x.status === s).length])),
      endedInRange: Object.fromEntries(ENDED.map((s) => [s, endedIn(s, r.start, r.end)])),
      withFailures: active.filter((s) => s.failures > 0).length,
      delivery: cur,
      deliveryPrev: prevStats,
      deliveryChange: prevStats
        ? { notifications: compare(cur.notifications, prevStats.notifications).change, acceptancePct: compare(cur.acceptancePct, prevStats.acceptancePct).change, clicks: compare(cur.clicks, prevStats.clicks).change }
        : null,
      clicksRecordedInRange: clicksInRange,
      byKind: countBy(inR, (d) => d.kind || "other"),
      history,
      growth: subGrowth,
      trackingSince: firstDispatch?.at || null,
    };

    return { ...meta(r), registered, targetClassSize: classSize, pwa, push };
  }
}

export const getAdoption = async (req, res) => {
  try {
    res.json(await adoptionData(rangeOf(req.query.range)));
  } catch (err) {
    fail(res, "adoption")(err);
  }
};

// ---------------------------------------------------------------------------------------------
// GET /api/owner/analytics/retention?range=&cohort=week|day
export async function retentionData(r, { cohort = "week", readOnly = false } = {}) {
  {
    const backfill = readOnly ? await AnalyticsMeta.findOne({ key: "backfill" }).lean() : await ensureBackfill();
    const groupBy = cohort === "day" ? "day" : "week";
    const today = istDay();
    const students = await loadStudents();
    const first = await Activity.findOne({}, { day: 1 }).sort({ day: 1 }).lean();
    const evidenceSince = first?.day || null;
    const crs = students.filter((s) => s.role === "admin");
    const crIds = crs.map((s) => new mongoose.Types.ObjectId(s.id));
    const crRows = await Activity.find({ userId: { $in: crIds }, day: { $gte: r.startDay } }, { actions: 1 }).lean();

    const cur = R.periodBreakdown(students, r.startDay, r.endDay);
    const prev = r.prev ? R.periodBreakdown(students, r.prev.startDay, r.prev.endDay) : null;
    const cmp = (k) => compare(cur[k], prev ? prev[k] : null);
    const days = chartDays(r);

    return {
      ...meta(r),
      definitions: {
        active: "Seen on PrepTrack that day: opened the app while signed in, signed in, or did any action (India time).",
        meaningful: `Did a meaningful academic action that day: ${MEANINGFUL_KINDS.join(", ")}.`,
        exact: "Day N (exact): share of a cohort active on exactly the Nth day after registration.",
        rolling: "Day N (rolling): share of a cohort active on the Nth day after registration or any later day.",
        eligibility: "A cohort's Day N appears once every member registered at least N full days ago; earlier it shows Not enough data.",
        reactivated: `Returning after at least ${reactivationGapDays()} days without activity.`,
        partial: "Cells marked ≥ fall before daily activity tracking began; they rest on sign-ins and dated content only, so they are lower bounds.",
      },
      evidenceSince,
      backfill: backfill?.value ? { ...backfill.value, at: backfill.at } : null,
      registered: students.length,
      targetClassSize: targetClassSize(),
      stickiness: R.stickiness(students, today),
      stickinessMeaningful: R.stickiness(students, today, "meaningfulDays"),
      weeklyReturning: R.weeklyReturningRate(students, today),
      period: {
        active: cmp("active"),
        newlyActive: cmp("newlyActive"),
        returning: cmp("returning"),
        reactivated: cmp("reactivated"),
        meaningful: cmp("meaningful"),
        beyondRegistration: cmp("beyondRegistration"),
      },
      cohorts: R.cohortTable(students, today, { groupBy, evidenceSince }),
      cohortsMeaningful: R.cohortTable(students, today, { groupBy, field: "meaningfulDays", evidenceSince }),
      checkpoints: RETENTION_DAYS,
      trend: R.dailyTrend(students, days[0], today),
      frequency: R.frequencyDistribution(students, today),
      frequencyMeaningful: R.frequencyDistribution(students, today, "meaningfulDays"),
      inactivity: R.inactivity(students, today),
      cr: {
        count: crs.length,
        stickiness: R.stickiness(crs, today),
        crWorkInRange: crRows.reduce((t, a) => t + (a.actions?.moderate || 0), 0),
        activeInRange: R.activeCount(crs, r.startDay, r.endDay),
      },
    };
  }
}

export const getRetention = async (req, res) => {
  try {
    res.json(await retentionData(rangeOf(req.query.range), { cohort: req.query.cohort }));
  } catch (err) {
    fail(res, "retention")(err);
  }
};

// ---------------------------------------------------------------------------------------------
// Technical health
export function summarizeBuckets(rows) {
  let hist = new Array(LATENCY_BOUNDS.length + 1).fill(0);
  let warmHist = new Array(LATENCY_BOUNDS.length + 1).fill(0);
  const t = { count: 0, s2xx: 0, s4xx: 0, s5xx: 0, s401: 0, s403: 0, s404: 0, s429: 0, totalMs: 0, maxMs: 0, dbConnectErrors: 0, cold: 0, dbWaitMs: 0, authMs: 0 };
  for (const b of rows) {
    for (const k of Object.keys(t)) if (k !== "maxMs") t[k] += b[k] || 0;
    t.maxMs = Math.max(t.maxMs, b.maxMs || 0);
    if (b.hist) hist = mergeHist(hist, b.hist);
    if (b.warmHist) warmHist = mergeHist(warmHist, b.warmHist);
  }
  const ok = t.count - t.s4xx - t.s5xx;
  return {
    requests: t.count,
    successful: ok,
    failed: t.s4xx + t.s5xx,
    s4xx: t.s4xx,
    s5xx: t.s5xx,
    unauthorized: t.s401 + t.s403,
    s401: t.s401,
    s403: t.s403,
    s404: t.s404,
    rateLimited: t.s429,
    rate4xxPct: pct(t.s4xx, t.count),
    rate5xxPct: pct(t.s5xx, t.count),
    avgMs: t.count ? Math.round(t.totalMs / t.count) : null,
    p50: percentileFromHist(hist, 50, t.maxMs),
    p95: percentileFromHist(hist, 95, t.maxMs),
    p99: percentileFromHist(hist, 99, t.maxMs),
    maxMs: t.count ? t.maxMs : null,
    // cold starts apart from everything else (recorded from Dec 2026; null before that)
    coldRequests: t.cold,
    warmP95: percentileFromHist(warmHist, 95, t.maxMs),
    avgDbWaitMs: t.cold ? Math.round(t.dbWaitMs / t.cold) : null, // per cold request
    dbConnectErrors: t.dbConnectErrors,
  };
}

// hourly UTC buckets are assigned to the India-time day (or hour) of their midpoint
export const bucketDay = (b) => istDay(new Date(+b.hour + 30 * 60000));

const MODELS = { users: User, materials: Material, discussions: Discussion, subjects: Subject, announcements: Notification, feedback: Feedback, activity: Activity, pushSubscriptions: PushSubscription, securityLogs: SecurityLog };

export async function runHealthCheck(source, { save = true } = {}) {
  const at = new Date();
  let dbOk = false;
  let dbLatencyMs = null;
  let note = "";
  try {
    if (mongoose.connection.readyState === 1) {
      const t0 = Date.now();
      await mongoose.connection.db.admin().command({ ping: 1 });
      dbLatencyMs = Date.now() - t0;
      dbOk = true;
    } else note = "Database not connected";
  } catch (err) {
    note = "Database ping failed";
    console.warn("Health check: database ping failed:", err.message);
  }
  const doc = { at, source, ok: dbOk, dbOk, dbLatencyMs, pushConfigured: pushEnabled(), note };
  if (dbOk && save) await HealthCheck.create(doc).catch(() => {});
  return doc;
}

// Roll yesterday's (and any missing recent days') hourly buckets into HealthDaily (called by the daily cron)
export async function rollupHealthDays(daysBack = 3) {
  const today = istDay();
  const out = [];
  for (let i = 1; i <= daysBack; i++) {
    const day = addDays(today, -i);
    const from = new Date(Date.parse(`${day}T00:00:00+05:30`) - 30 * 60000);
    const to = new Date(+from + DAY_MS);
    const rows = (await MetricBucket.find({ hour: { $gte: from, $lt: to } }).lean()).filter((b) => bucketDay(b) === day);
    if (!rows.length) continue;
    const s = summarizeBuckets(rows);
    await HealthDaily.updateOne(
      { day },
      { $set: { count: s.requests, s4xx: s.s4xx, s5xx: s.s5xx, s401: s.s401, s403: s.s403, s429: s.rateLimited, avgMs: s.avgMs, p50: s.p50, p95: s.p95, p99: s.p99, dbConnectErrors: s.dbConnectErrors } },
      { upsert: true }
    );
    out.push(day);
  }
  return out;
}

// GET /api/owner/analytics/health?range=
export async function healthData(r, { readOnly = false } = {}) {
  {
    if (!readOnly) await flushMetrics({ force: true });
    const now = new Date();
    const th = healthThresholds();
    const fromAll = r.prev?.start || r.start;
    const days = chartDays(r);
    const chartFrom = new Date(Math.min(+fromAll, Date.parse(`${days[0]}T00:00:00+05:30`) - 30 * 60000));

    const [buckets, daily, errors, logs, dispatches, lastCron, devicesSeen, check, dbStats, counts] = await Promise.all([
      MetricBucket.find({ hour: { $gte: new Date(+chartFrom - 3600000) } }).lean(),
      HealthDaily.find({ day: { $gte: days[0] } }).lean(),
      AppError.find({ lastAt: { $gte: fromAll } }).sort({ lastAt: -1 }).limit(500).lean(),
      SecurityLog.find({ createdAt: { $gte: fromAll }, eventType: { $in: ["Login Success", "Login Failure", "Account Lock", "Password Reset"] } }, { eventType: 1, ipAddress: 1, userId: 1, createdAt: 1 }).lean(),
      PushDispatch.find({ at: { $gte: fromAll } }).lean(),
      HealthCheck.findOne({ source: "cron" }).sort({ at: -1 }).lean(),
      AnalyticsDevice.countDocuments({ lastSeenAt: { $gte: r.start }, legacy: { $ne: true } }),
      runHealthCheck("dashboard", { save: !readOnly }),
      mongoose.connection.db.stats().catch(() => null),
      Promise.all(Object.entries(MODELS).map(([k, M]) => M.estimatedDocumentCount().then((n) => [k, n]).catch(() => [k, null]))),
    ]);

    const curB = buckets.filter((b) => b.hour >= new Date(+r.start - 30 * 60000) && b.hour <= now);
    const prevB = r.prev ? buckets.filter((b) => b.hour >= new Date(+r.prev.start - 30 * 60000) && b.hour < new Date(+r.prev.end - 30 * 60000)) : null;
    const app = summarizeBuckets(curB);
    // The API status judges what students experience: owner-only endpoints (heavy dashboard
    // aggregations used by one person) are counted in the totals but left out of the status,
    // and so are the external owner report's requests (/api/analytics/owner-report) and the
    // scheduled daily jobs (/api/cron), which take seconds and no student waits for.
    const notStudentRoute = (b) => / \/api\/(owner|analytics\/owner-report|cron)(\/|$)/.test(b.route);
    const studentApp = summarizeBuckets(curB.filter((b) => !notStudentRoute(b)));
    const appPrev = prevB ? summarizeBuckets(prevB) : null;

    // slowest endpoints (at least 5 requests), by p95
    const byRoute = new Map();
    for (const b of curB) {
      if (b.route.startsWith("(")) continue;
      if (!byRoute.has(b.route)) byRoute.set(b.route, []);
      byRoute.get(b.route).push(b);
    }
    const endpoints = [...byRoute].map(([route, rows]) => ({ route, ...summarizeBuckets(rows) }));
    const slowest = endpoints.filter((e) => e.requests >= 5).sort((a, b) => (b.p95 || 0) - (a.p95 || 0)).slice(0, 8);
    const failing = endpoints.filter((e) => e.s5xx > 0).sort((a, b) => b.s5xx - a.s5xx).slice(0, 8);

    // chart: per hour for today, per day otherwise (older days from HealthDaily)
    let series;
    if (r.key === "today") {
      const hours = new Map();
      for (const b of curB) {
        const k = new Date(+b.hour).toISOString();
        if (!hours.has(k)) hours.set(k, []);
        hours.get(k).push(b);
      }
      series = [...hours].sort().map(([hour, rows]) => {
        const s = summarizeBuckets(rows);
        return { label: hour, requests: s.requests, s4xx: s.s4xx, s5xx: s.s5xx, p95: s.p95, avgMs: s.avgMs };
      });
    } else {
      const dailyMap = new Map(daily.map((d) => [d.day, d]));
      series = days.map((day) => {
        const rows = buckets.filter((b) => bucketDay(b) === day);
        if (rows.length) {
          const s = summarizeBuckets(rows);
          return { label: day, requests: s.requests, s4xx: s.s4xx, s5xx: s.s5xx, p95: s.p95, avgMs: s.avgMs };
        }
        const d = dailyMap.get(day);
        return { label: day, requests: d?.count ?? 0, s4xx: d?.s4xx ?? 0, s5xx: d?.s5xx ?? 0, p95: d?.p95 ?? null, avgMs: d?.avgMs ?? null };
      });
    }

    // errors
    const errCur = errors.filter((e) => e.lastAt >= r.start);
    const errSum = (list, comp) => list.filter((e) => !comp || e.component === comp).reduce((t, e) => t + (e.count || 0), 0);
    const recentErrors = errCur.slice(0, 60).map((e) => ({ at: e.lastAt, firstAt: e.firstAt, severity: e.severity, component: e.component, message: e.message, route: e.route, count: e.count }));
    const errorsByComponent = errCur.reduce((m, e) => ({ ...m, [e.component]: (m[e.component] || 0) + (e.count || 0) }), {});

    // auth
    const logsCur = logs.filter((l) => l.createdAt >= r.start);
    const logsPrev = r.prev ? logs.filter((l) => l.createdAt >= r.prev.start && l.createdAt < r.prev.end) : null;
    const ev = (list, t) => (list ? list.filter((l) => l.eventType === t).length : null);
    const suspicious = suspiciousActivity(logsCur, suspiciousThresholds());

    // database
    const storageMB = dbStats ? +((dbStats.storageSize + (dbStats.indexSize || 0)) / 1048576).toFixed(1) : null;
    const storagePct = storageMB != null ? pct(storageMB, DB_LIMIT_MB) : null;
    const dbFailed = errSum(errCur, "db");

    // push delivery
    const dCur = dispatches.filter((d) => d.at >= r.start && d.audience !== "owner");
    const attempted = dCur.reduce((t, d) => t + d.attempted, 0);
    const pushFailed = dCur.reduce((t, d) => t + d.failed, 0);
    const pushTimedOut = dCur.reduce((t, d) => t + d.timedOut, 0);
    const subscribeRoute = endpoints.find((e) => e.route === "POST /api/push/subscribe");

    // statuses
    const apiStatus = studentApp.requests < th.minRequests ? "unknown" : worst([statusFor(studentApp.rate5xxPct, th.errorRate5xx), statusFor(studentApp.p95, th.p95Ms)]);
    const dbStatus = !check.dbOk ? "critical" : worst([statusFor(check.dbLatencyMs, th.dbLatencyMs), storagePct == null ? "unknown" : statusFor(storagePct, th.storagePct)]);
    const authStatus = !logsCur.length ? "unknown" : suspicious.length ? "degraded" : "healthy";
    const feStatus = devicesSeen ? statusFor(errSum(errCur, "frontend"), th.frontendErrors) : "unknown";
    const pushStatus = !pushEnabled() || attempted < 5 ? "unknown" : statusFor(pct(pushFailed + pushTimedOut, attempted), th.pushFailurePct);
    const cronAgeH = lastCron ? (now - lastCron.at) / 3600000 : null;
    const cronStatus = cronAgeH == null || cronAgeH > th.scheduledCheckMaxAgeHours ? "unknown" : lastCron.ok ? "healthy" : "critical";
    const components = [
      { key: "api", label: "API", status: apiStatus, reason: apiStatus === "unknown" ? `Fewer than ${th.minRequests} student-facing requests in this period` : `Student-facing requests: 5xx ${studentApp.rate5xxPct ?? 0}% · p95 ${studentApp.p95 ?? "—"} ms (owner pages excluded)` },
      { key: "db", label: "Database", status: dbStatus, reason: check.dbOk ? `Ping ${check.dbLatencyMs} ms · storage ${storagePct ?? "?"}%` : check.note },
      { key: "auth", label: "Sign-in & security", status: authStatus, reason: authStatus === "unknown" ? "No sign-in events in this period" : `${suspicious.length} suspicious pattern(s)` },
      { key: "frontend", label: "App in browsers", status: feStatus, reason: feStatus === "unknown" ? "No device has reported in this period" : `${errSum(errCur, "frontend")} browser error(s)` },
      { key: "push", label: "Notifications", status: pushStatus, reason: !pushEnabled() ? "Push is not configured on the server" : attempted < 5 ? "Too few deliveries to judge" : `${pct(pushFailed + pushTimedOut, attempted)}% failed or unanswered` },
      { key: "cron", label: "Scheduled check", status: cronStatus, reason: lastCron ? `Last run ${lastCron.at.toISOString()}` : "No scheduled check has run yet" },
    ];

    return {
      ...meta(r),
      overall: overallStatus(components),
      components,
      thresholds: { ...th, suspicious: suspiciousThresholds() },
      monitoring: {
        method: "Request-based: every API request handled by the server is timed and counted (buffered up to 15 s per server instance, so totals are a lower bound). This is not uptime monitoring.",
        scheduled: "Vercel Cron calls /api/cron/daily once a day; it pings the database and records the result. One check a day cannot establish uptime.",
        lastScheduledCheck: lastCron ? { at: lastCron.at, ok: lastCron.ok, dbLatencyMs: lastCron.dbLatencyMs } : null,
        lastDashboardCheck: { at: check.at, ok: check.ok, dbLatencyMs: check.dbLatencyMs },
      },
      studentFacing: { requests: studentApp.requests, rate5xxPct: studentApp.rate5xxPct, p50: studentApp.p50, p95: studentApp.p95, p99: studentApp.p99, avgMs: studentApp.avgMs, coldRequests: studentApp.coldRequests, warmP95: studentApp.warmP95, avgDbWaitMs: studentApp.avgDbWaitMs },
      app: { ...app, change: appPrev ? { requests: compare(app.requests, appPrev.requests).change, rate5xxPct: compare(app.rate5xxPct, appPrev.rate5xxPct).change, p95: compare(app.p95, appPrev.p95).change } : null, previous: appPrev },
      slowest,
      failing,
      series,
      errors: { recent: recentErrors, byComponent: errorsByComponent, total: errSum(errCur), frontend: errSum(errCur, "frontend") },
      database: {
        connected: mongoose.connection.readyState === 1,
        pingMs: check.dbLatencyMs,
        storageMB,
        dataMB: dbStats ? +(dbStats.dataSize / 1048576).toFixed(1) : null,
        limitMB: DB_LIMIT_MB,
        storagePct,
        collections: Object.fromEntries(counts),
        failedOperations: dbFailed,
        connectionErrors: app.dbConnectErrors,
      },
      auth: {
        signIns: compare(ev(logsCur, "Login Success"), ev(logsPrev, "Login Success")),
        failedSignIns: compare(ev(logsCur, "Login Failure"), ev(logsPrev, "Login Failure")),
        lockouts: compare(ev(logsCur, "Account Lock"), ev(logsPrev, "Account Lock")),
        passwordResets: compare(ev(logsCur, "Password Reset"), ev(logsPrev, "Password Reset")),
        unauthorized: compare(app.unauthorized, appPrev?.unauthorized ?? null),
        rateLimited: compare(app.rateLimited, appPrev?.rateLimited ?? null),
        rateLimitNote: "429 answers come from the sign-in lockout (5 wrong passwords). There is no general per-IP rate limiter.",
        suspicious,
      },
      pwaPush: {
        serviceWorkerFailures: errSum(errCur, "sw"),
        subscribeFailures: errSum(errCur, "push") + (subscribeRoute ? subscribeRoute.failed : 0),
        pushServiceErrors: pushFailed,
        unansweredDeliveries: pushTimedOut,
        dispatchFailures: dCur.filter((d) => d.failed + d.timedOut > 0).length,
        dispatches: dCur.length,
        attempted,
      },
    };
  }
}

export const getHealth = async (req, res) => {
  try {
    res.json(await healthData(rangeOf(req.query.range)));
  } catch (err) {
    fail(res, "health")(err);
  }
};

// POST /api/owner/analytics/backfill — recover history again (idempotent)
export const runBackfill = async (req, res) => {
  try {
    res.json(await backfillAnalytics());
  } catch (err) {
    fail(res, "backfill")(err);
  }
};

// For the roster in the existing overview: lifetime last active day per student
export async function lastActiveByUser(ids) {
  const rows = await StudentEngagement.find({ userId: { $in: ids } }, { userId: 1, lastActiveDay: 1, lastActiveAt: 1, days: 1 }).lean();
  return new Map(rows.map((r) => [String(r.userId), r]));
}

export const _test = { summarizeBuckets, cumulativeByDay, AnalyticsMeta };
