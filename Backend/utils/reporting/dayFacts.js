// Figures for single India-time days, recomputed from stored records: registrations, active students,
// uploads, forum posts and reactions, announcements, notifications, installs, API traffic, sign-ins.
// Used to finalise a day's snapshot after midnight, to fill history for days without a snapshot
// (backfill), and for day-to-day comparisons. One query per collection for the whole range.
//
// A figure is null (never 0) for days before its tracking existed or after its records expired
// (activity rows last 120 days, request metrics 90 days), and `coverage` says from when each kind
// of record exists. Totals ("registered_total", "uploads_total", "threads_total") count records that
// still exist: deleted accounts or posts are not in them.
import User from "../../models/User.js";
import Activity from "../../models/Activity.js";
import StudentEngagement from "../../models/StudentEngagement.js";
import Material from "../../models/Material.js";
import Discussion from "../../models/Discussion.js";
import Notification from "../../models/Notification.js";
import Feedback from "../../models/Feedback.js";
import PushDispatch from "../../models/PushDispatch.js";
import PushSubscription from "../../models/PushSubscription.js";
import AnalyticsDevice from "../../models/AnalyticsDevice.js";
import MetricBucket from "../../models/MetricBucket.js";
import HealthDaily from "../../models/HealthDaily.js";
import SecurityLog from "../../models/SecurityLog.js";
import { openClasses, inClasses } from "../../config/community.js";
import { istDay, istStart, addDays, dayList, createdAtOf } from "../analytics/time.js";
import * as R from "../analytics/retention.js";
import { summarizeBuckets, bucketDay } from "../../controllers/ownerAnalyticsController.js";

export const DAY_FACT_KEYS = [
  "registrations",
  "registered_total",
  "active_students",
  "meaningful_students",
  "newly_active_students",
  "returning_students",
  "wau",
  "mau",
  "material_opens",
  "students_opening_materials",
  "standalone_students",
  "uploads",
  "uploads_total",
  "threads",
  "replies",
  "reactions",
  "threads_total",
  "announcements",
  "feedback",
  "notifications_sent",
  "push_attempted",
  "push_accepted",
  "push_clicks",
  "new_installs",
  "new_push_subscriptions",
  "api_requests",
  "api_5xx",
  "api_p95_ms",
  "sign_ins",
  "failed_sign_ins",
];

// When each kind of record starts, as India-time days (null: none yet)
export async function trackingCoverage() {
  const first = async (Model, filter, field, sortField = field) => {
    const row = await Model.findOne(filter, { [field]: 1 }).sort({ [sortField]: 1 }).lean();
    if (!row) return null;
    const v = field.split(".").reduce((o, k) => o?.[k], row);
    return typeof v === "string" ? v : v ? istDay(v) : null;
  };
  const [activity, pwa, dispatch, devices, metrics, healthDaily] = await Promise.all([
    first(Activity, {}, "day"),
    first(Activity, { pwa: { $exists: true } }, "day"),
    first(PushDispatch, {}, "at"),
    first(AnalyticsDevice, { legacy: { $ne: true } }, "firstSeenAt"),
    first(MetricBucket, {}, "hour"),
    first(HealthDaily, {}, "day"),
  ]);
  const apiSince = [metrics, healthDaily].filter(Boolean).sort()[0] || null;
  return {
    activity_rows_since: activity, // daily activity rows (opens, actions, standalone use)
    standalone_flag_since: pwa,
    push_dispatch_since: dispatch,
    device_reports_since: devices,
    api_metrics_since: apiSince,
    activity_rows_expire_after_days: 120,
    api_hourly_metrics_expire_after_days: 90,
  };
}

const inDay = (d, day) => d && istDay(d) === day;

export async function dayFactsRange(fromDay, toDay, { now = new Date(), coverage = null } = {}) {
  const today = istDay(now);
  const to = toDay > today ? today : toDay;
  const days = dayList(fromDay, to);
  if (!days.length) return { days: [], coverage: coverage || (await trackingCoverage()) };
  const start = istStart(fromDay);
  const end = to >= today ? now : istStart(addDays(to, 1));
  const scope = inClasses(openClasses());

  const users = await User.find({ ...scope, isOwner: { $ne: true } }, { _id: 1, role: 1 }).lean();
  const ids = users.map((u) => u._id);
  const idSet = new Set(ids.map(String));
  const isMember = (id) => id && idSet.has(String(id));

  const [cov, eng, acts, mats, discussions, notes, feedback, dispatches, subs, devices, buckets, daily, logs] = await Promise.all([
    coverage || trackingCoverage(),
    StudentEngagement.find({ userId: { $in: ids } }, { userId: 1, days: 1, meaningfulDays: 1 }).lean(),
    Activity.find({ userId: { $in: ids }, day: { $gte: fromDay, $lte: to } }, { userId: 1, day: 1, actions: 1, pwa: 1 }).lean(),
    Material.find(scope, { createdAt: 1 }).lean(),
    Discussion.find(scope, { createdAt: 1, authorId: 1, byOwner: 1, reactions: 1, "comments.createdAt": 1, "comments.removed": 1, "comments.reactions": 1 }).lean(),
    Notification.find({ ...scope, createdAt: { $gte: start, $lt: end } }, { createdAt: 1 }).lean(),
    Feedback.find({ userId: { $in: ids }, createdAt: { $gte: start, $lt: end } }, { createdAt: 1 }).lean(),
    PushDispatch.find({ at: { $gte: start, $lt: end }, audience: { $ne: "owner" } }).lean(),
    PushSubscription.find({ userId: { $in: ids }, isOwner: { $ne: true } }, { firstSubscribedAt: 1, createdAt: 1 }).lean(),
    AnalyticsDevice.find({ userId: { $in: ids }, "install.firstDetectedAt": { $gte: start, $lt: end } }, { "install.firstDetectedAt": 1 }).lean(),
    MetricBucket.find({ hour: { $gte: new Date(+start - 3600000), $lt: end } }).lean(),
    HealthDaily.find({ day: { $gte: fromDay, $lte: to } }).lean(),
    SecurityLog.find({ createdAt: { $gte: start, $lt: end }, eventType: { $in: ["Login Success", "Login Failure"] } }, { eventType: 1, userId: 1, createdAt: 1 }).lean(),
  ]);

  const byEng = new Map(eng.map((e) => [String(e.userId), e]));
  const students = R.normalizeStudents(
    users.map((u) => ({ id: String(u._id), role: u.role, regDay: istDay(createdAtOf(u._id)), days: byEng.get(String(u._id))?.days || [], meaningfulDays: byEng.get(String(u._id))?.meaningfulDays || [] }))
  );
  const dailyHealth = new Map(daily.map((d) => [d.day, d]));
  const after = (since, day) => !!since && day >= since;
  const activityOk = (day) => after(cov.activity_rows_since, day) && day >= addDays(today, -119);
  const apiOk = (day) => after(cov.api_metrics_since, day);

  const reactionsOn = (list, day) => (list || []).filter((x) => isMember(x.userId) && inDay(x.at, day)).length;

  const out = days.map((day) => {
    const dayEnd = day >= today ? now : istStart(addDays(day, 1));
    const breakdown = R.periodBreakdown(students, day, day);
    const stick = R.stickiness(students, day);
    const dayActs = acts.filter((a) => a.day === day);
    const comments = discussions.flatMap((d) => (d.comments || []).filter((c) => !c.removed));
    const disp = dispatches.filter((d) => inDay(d.at, day));
    const sum = (k) => disp.reduce((t, d) => t + (d[k] || 0), 0);
    const tracked = disp.filter((d) => d.clickTracked !== false);
    let api = null;
    if (apiOk(day)) {
      const rows = buckets.filter((b) => bucketDay(b) === day);
      if (rows.length) {
        const s = summarizeBuckets(rows);
        api = { requests: s.requests, s5xx: s.s5xx, p95: s.p95 };
      } else if (dailyHealth.has(day)) {
        const d = dailyHealth.get(day);
        api = { requests: d.count ?? null, s5xx: d.s5xx ?? null, p95: d.p95 ?? null };
      } else api = { requests: 0, s5xx: 0, p95: null };
    }
    const opens = activityOk(day) ? dayActs.reduce((t, a) => t + (a.actions?.open || 0), 0) : null;
    return {
      day,
      complete: day < today,
      registrations: students.filter((s) => s.regDay === day).length,
      registered_total: students.filter((s) => s.regDay <= day).length,
      active_students: breakdown.active,
      meaningful_students: breakdown.meaningful,
      newly_active_students: breakdown.newlyActive,
      returning_students: breakdown.returning,
      wau: stick.wau,
      mau: stick.mau,
      material_opens: opens,
      students_opening_materials: activityOk(day) ? dayActs.filter((a) => (a.actions?.open || 0) > 0).length : null,
      standalone_students: after(cov.standalone_flag_since, day) && activityOk(day) ? dayActs.filter((a) => a.pwa).length : null,
      uploads: mats.filter((m) => inDay(m.createdAt, day)).length,
      uploads_total: mats.filter((m) => m.createdAt < dayEnd).length,
      threads: discussions.filter((d) => inDay(d.createdAt, day)).length,
      replies: comments.filter((c) => inDay(c.createdAt, day)).length,
      reactions: discussions.reduce((t, d) => t + reactionsOn(d.reactions, day) + (d.comments || []).reduce((u, c) => u + reactionsOn(c.reactions, day), 0), 0),
      threads_total: discussions.filter((d) => d.createdAt < dayEnd).length,
      announcements: notes.filter((n) => inDay(n.createdAt, day)).length,
      feedback: feedback.filter((f) => inDay(f.createdAt, day)).length,
      notifications_sent: after(cov.push_dispatch_since, day) ? disp.length : null,
      push_attempted: after(cov.push_dispatch_since, day) ? sum("attempted") : null,
      push_accepted: after(cov.push_dispatch_since, day) ? sum("accepted") : null,
      push_clicks: after(cov.push_dispatch_since, day) ? tracked.reduce((t, d) => t + (d.clicks || 0), 0) : null,
      new_installs: after(cov.device_reports_since, day) ? devices.filter((d) => inDay(d.install.firstDetectedAt, day)).length : null,
      new_push_subscriptions: subs.filter((s) => inDay(s.firstSubscribedAt || s.createdAt, day)).length,
      api_requests: api ? api.requests : null,
      api_5xx: api ? api.s5xx : null,
      api_p95_ms: api ? api.p95 : null,
      sign_ins: logs.filter((l) => l.eventType === "Login Success" && isMember(l.userId) && inDay(l.createdAt, day)).length,
      failed_sign_ins: logs.filter((l) => l.eventType === "Login Failure" && inDay(l.createdAt, day)).length,
      lower_bound: !after(cov.activity_rows_since, day), // activity before daily tracking rests on sign-ins and content dates only
    };
  });
  return { days: out, coverage: cov };
}

