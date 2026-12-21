// Lifetime engagement per student (models/StudentEngagement.js) and recovery of history from
// records the database already had before analytics existed.
import mongoose from "mongoose";
import StudentEngagement from "../../models/StudentEngagement.js";
import AnalyticsMeta from "../../models/AnalyticsMeta.js";
import AnalyticsDevice from "../../models/AnalyticsDevice.js";
import User from "../../models/User.js";
import Activity from "../../models/Activity.js";
import SecurityLog from "../../models/SecurityLog.js";
import Material from "../../models/Material.js";
import Discussion from "../../models/Discussion.js";
import Feedback from "../../models/Feedback.js";
import PushSubscription from "../../models/PushSubscription.js";
import { MEANINGFUL_KINDS } from "../../config/analytics.js";
import { openClasses, inClasses } from "../../config/community.js";
import { istDay } from "./time.js";
import { parseLegacyLabel } from "./device.js";

const written = new Map(); // "user|day|m" -> true, so each kind of mark is written once per day per instance

// Mark a student active on `day` (and meaningfully active if `meaningful`). Never throws.
export function noteEngagement(userId, { day = istDay(), meaningful = false, at = new Date(), newDay = false } = {}) {
  try {
    const kd = `${userId}|${day}|d`;
    const km = `${userId}|${day}|m`;
    const needDay = newDay || !written.has(kd);
    const needMeaningful = meaningful && !written.has(km);
    if (!needDay && !needMeaningful) return;
    written.set(kd, true);
    if (needMeaningful) written.set(km, true);
    if (written.size > 20000) written.clear();
    const add = { days: day };
    if (needMeaningful) add.meaningfulDays = day;
    return StudentEngagement.updateOne(
      { userId },
      { $addToSet: add, $min: { firstActiveDay: day }, $max: { lastActiveDay: day, lastActiveAt: at } },
      { upsert: true }
    ).catch((err) => {
      if (err?.code !== 11000) console.warn("Engagement tracking skipped:", err.message);
    });
  } catch {
    /* analytics must never break a request */
  }
}

export const isMeaningful = (kind) => MEANINGFUL_KINDS.includes(kind);

// ---------------------------------------------------------------------------------------------
// Backfill: recover activity days from records that already exist. Idempotent ($addToSet), so it
// can run any number of times. Only real evidence is used:
//   Activity rows (daily, since tracking began)       -> active day; meaningful if a meaningful kind
//   SecurityLog "Login Success"                         -> active day
//   Material uploads (uploaderId, createdAt)            -> active + meaningful
//   Forum questions and replies (authorId, createdAt)   -> active + meaningful
//   Feedback (userId, createdAt)                        -> active + meaningful
// Announcement reads have no timestamp, so they can't be dated and aren't used.
// Push subscriptions whose device label ends in "(app)" were created inside the installed app:
// they become inferred PWA installations dated at the subscription's creation.
export const BACKFILL_VERSION = 1;

export async function backfillAnalytics() {
  const started = Date.now();
  const members = await User.find({ ...inClasses(openClasses()), isOwner: { $ne: true } }, { _id: 1, branch: 1, batch: 1, role: 1 }).lean();
  const ids = new Set(members.map((u) => String(u._id)));
  const days = new Map(); // id -> Set
  const mdays = new Map();
  const add = (map, id, day) => {
    if (!id || !ids.has(String(id)) || !day) return;
    const k = String(id);
    if (!map.has(k)) map.set(k, new Set());
    map.get(k).add(day);
  };
  const both = (id, at) => {
    const d = istDay(at);
    add(days, id, d);
    add(mdays, id, d);
  };

  const [acts, logins, materials, discussions, feedback, subs] = await Promise.all([
    Activity.find({}, { userId: 1, day: 1, actions: 1 }).lean(),
    SecurityLog.find({ eventType: "Login Success", userId: { $ne: null } }, { userId: 1, createdAt: 1 }).lean(),
    Material.find({ uploaderId: { $ne: null } }, { uploaderId: 1, createdAt: 1 }).lean(),
    Discussion.find({}, { authorId: 1, createdAt: 1, "comments.authorId": 1, "comments.createdAt": 1 }).lean(),
    Feedback.find({ userId: { $ne: null } }, { userId: 1, createdAt: 1 }).lean(),
    PushSubscription.find({ isOwner: { $ne: true } }, { userId: 1, device: 1, createdAt: 1, branch: 1, batch: 1 }).lean(),
  ]);
  for (const a of acts) {
    add(days, a.userId, a.day);
    if (MEANINGFUL_KINDS.some((k) => (a.actions?.[k] || 0) > 0)) add(mdays, a.userId, a.day);
  }
  for (const l of logins) add(days, l.userId, istDay(l.createdAt));
  for (const m of materials) if (m.createdAt) both(m.uploaderId, m.createdAt);
  for (const d of discussions) {
    if (d.authorId && d.createdAt) both(d.authorId, d.createdAt);
    for (const c of d.comments || []) if (c.authorId && c.createdAt) both(c.authorId, c.createdAt);
  }
  for (const f of feedback) if (f.createdAt) both(f.userId, f.createdAt);

  const ops = [];
  for (const [id, set] of days) {
    const list = [...set].sort();
    const m = [...(mdays.get(id) || [])].sort();
    ops.push({
      updateOne: {
        filter: { userId: new mongoose.Types.ObjectId(id) },
        update: {
          $addToSet: { days: { $each: list }, ...(m.length ? { meaningfulDays: { $each: m } } : {}) },
          $min: { firstActiveDay: list[0] },
          $max: { lastActiveDay: list[list.length - 1] },
        },
        upsert: true,
      },
    });
  }
  if (ops.length) await StudentEngagement.bulkWrite(ops, { ordered: false });

  // inferred installs from old push subscription labels
  const byId = new Map(members.map((u) => [String(u._id), u]));
  const devOps = [];
  for (const s of subs) {
    const info = parseLegacyLabel(s.device);
    const u = byId.get(String(s.userId));
    if (!info.standalone || !u || !s.createdAt) continue;
    devOps.push({
      updateOne: {
        filter: { userId: s.userId, deviceId: `legacy-sub-${s._id}` },
        update: {
          $setOnInsert: {
            branch: u.branch, batch: u.batch, role: u.role, isOwner: false, legacy: true,
            platform: info.platform, browser: info.browser, firstSeenAt: s.createdAt, lastSeenAt: s.createdAt,
            "install.firstStandaloneAt": s.createdAt, "install.lastStandaloneAt": s.createdAt,
            "install.firstDetectedAt": s.createdAt, "install.source": "legacy-push-label",
          },
        },
        upsert: true,
      },
    });
  }
  // a legacy device that a real device has since taken over (merged in analyticsController) stays merged
  const merged = new Set((await AnalyticsMeta.findOne({ key: "legacy-merged" }).lean())?.value || []);
  const devWrites = devOps.filter((o) => !merged.has(o.updateOne.filter.deviceId));
  if (devWrites.length) await AnalyticsDevice.bulkWrite(devWrites, { ordered: false });

  const result = {
    version: BACKFILL_VERSION,
    students: days.size,
    activeDays: [...days.values()].reduce((t, s) => t + s.size, 0),
    meaningfulDays: [...mdays.values()].reduce((t, s) => t + s.size, 0),
    sources: { activityRows: acts.length, signIns: logins.length, uploads: materials.length, forumQuestions: discussions.length, feedback: feedback.length },
    inferredInstallsFromPushLabels: devWrites.length,
    ms: Date.now() - started,
  };
  await AnalyticsMeta.updateOne({ key: "backfill" }, { $set: { value: result, at: new Date() } }, { upsert: true });
  return result;
}

// Run the backfill once (the first time the owner opens analytics after deploying)
let backfillOnce = null;
export async function ensureBackfill() {
  const meta = await AnalyticsMeta.findOne({ key: "backfill" }).lean();
  if (meta?.value?.version >= BACKFILL_VERSION) return meta;
  backfillOnce ||= backfillAnalytics().finally(() => (backfillOnce = null));
  await backfillOnce;
  return AnalyticsMeta.findOne({ key: "backfill" }).lean();
}
