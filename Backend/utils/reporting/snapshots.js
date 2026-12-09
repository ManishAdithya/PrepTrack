// Daily analytics snapshots (collection analytics_daily_snapshots, models/AnalyticsDailySnapshot.js).
//
//   generateSnapshot  the evening run (Vercel Cron, about 10 PM India time) or "Generate snapshot now":
//                     stores today's compact owner report and the day's facts so far, as provisional
//   finalizeDays      after midnight: recomputes the last few days' facts for the whole day and marks
//                     them final (a final snapshot is never changed again)
//   backfillSnapshots fills days that have no snapshot with day facts recomputed from stored records
//                     (source "backfill", report null): nothing is invented
//
// Runs are idempotent and safe to retry. A run claims the day's row with a short lock, so two runs
// (a cron retry and a manual click) never work on the same day at once.
import AnalyticsDailySnapshot from "../../models/AnalyticsDailySnapshot.js";
import { HISTORY, targetClassSize } from "../../config/analytics.js";
import { istDay, addDays, dayList, rangeOf } from "../analytics/time.js";
import { buildOwnerReport } from "./report.js";
import { dayFactsRange, trackingCoverage } from "./dayFacts.js";

export const SNAPSHOT_SCHEMA_VERSION = 1;
const LOCK_MS = 3 * 60000;
// Vercel Cron (Hobby plan): once a day, started at some point within the scheduled hour.
export const SNAPSHOT_CRON = { schedule: "0 16 * * *", utcHour: 16, note: "Vercel starts it between 16:00 and 16:59 UTC, i.e. between 9:30 and 10:29 PM India time (Hobby cron precision is one hour)." };

const clean = (err) => String(err?.message || err || "error").replace(/mongodb(\+srv)?:\/\/\S+/gi, "[db]").slice(0, 200);

async function claim(day, now, source) {
  try {
    return await AnalyticsDailySnapshot.findOneAndUpdate(
      { day, status: { $ne: "final" }, $or: [{ lockUntil: null }, { lockUntil: { $lte: now } }] },
      { $set: { lockUntil: new Date(+now + LOCK_MS) }, $inc: { attempts: 1 }, $setOnInsert: { schemaVersion: SNAPSHOT_SCHEMA_VERSION, day, source, status: "pending" } },
      { upsert: true, new: true }
    ).lean();
  } catch (err) {
    if (err.code === 11000) return null; // final already, or another run holds it
    throw err;
  }
}

// Today's snapshot (provisional). Returns { day, status, skipped? }
export async function generateSnapshot({ source = "cron", now = new Date() } = {}) {
  const day = istDay(now);
  const doc = await claim(day, now, source);
  if (!doc) {
    const existing = await AnalyticsDailySnapshot.findOne({ day }, { status: 1, lockUntil: 1 }).lean();
    return { day, status: existing?.status || "unknown", skipped: existing?.status === "final" ? "already_final" : "in_progress" };
  }
  try {
    const r = rangeOf("today", now);
    const [report, facts] = await Promise.all([buildOwnerReport({ r, label: "today", now, compact: true, source: "snapshot" }), dayFactsRange(day, day, { now })]);
    await AnalyticsDailySnapshot.updateOne(
      { _id: doc._id, status: { $ne: "final" } },
      {
        $set: {
          schemaVersion: SNAPSHOT_SCHEMA_VERSION,
          status: "provisional",
          source,
          generatedAt: now,
          period: { startDay: r.startDay, endDay: r.endDay, timezone: "Asia/Kolkata" },
          classSize: targetClassSize(),
          report,
          dayFacts: facts.days[0] || null,
          dayFactsAt: now,
          dataQuality: { ...report.data_quality, tracking_coverage: facts.coverage },
          lastError: "",
          lockUntil: null,
        },
      }
    );
    return { day, status: "provisional", generatedAt: now };
  } catch (err) {
    console.error("Snapshot failed:", clean(err));
    await AnalyticsDailySnapshot.updateOne(
      { _id: doc._id },
      { $set: { lastError: clean(err), lockUntil: null, ...(doc.report ? {} : { status: "failed" }) } }
    ).catch(() => {});
    return { day, status: doc.report ? doc.status : "failed", error: clean(err) };
  }
}

// Mark the last `daysBack` complete days final, with their facts recomputed for the whole day.
export async function finalizeDays({ now = new Date(), daysBack = 3 } = {}) {
  const today = istDay(now);
  const from = addDays(today, -daysBack);
  const to = addDays(today, -1);
  const existing = await AnalyticsDailySnapshot.find({ day: { $gte: from, $lte: to } }, { day: 1, status: 1 }).lean();
  const final = new Set(existing.filter((d) => d.status === "final").map((d) => d.day));
  const todo = dayList(from, to).filter((d) => d >= HISTORY.launchDay && !final.has(d));
  if (!todo.length) return { finalized: [] };
  const facts = await dayFactsRange(todo[0], todo[todo.length - 1], { now });
  const out = [];
  for (const day of todo) {
    const f = facts.days.find((x) => x.day === day);
    const had = existing.find((d) => d.day === day);
    try {
      const res = await AnalyticsDailySnapshot.updateOne(
        { day, status: { $ne: "final" }, $or: [{ lockUntil: null }, { lockUntil: { $lte: now } }] },
        {
          $set: { status: "final", finalizedAt: now, dayFacts: f, dayFactsAt: now, lockUntil: null },
          $setOnInsert: { schemaVersion: SNAPSHOT_SCHEMA_VERSION, day, source: "recovered", report: null, classSize: targetClassSize(), dataQuality: { tracking_coverage: facts.coverage, note: "No evening snapshot was taken this day; only day facts recomputed from stored records." } },
        },
        { upsert: !had }
      );
      if (res.modifiedCount || res.upsertedCount) out.push(day);
    } catch (err) {
      if (err.code !== 11000) console.error("Finalize snapshot failed:", day, clean(err));
    }
  }
  return { finalized: out };
}

// Days since the launch with no snapshot at all get day facts recomputed from stored records.
export async function backfillSnapshots({ now = new Date() } = {}) {
  const today = istDay(now);
  const from = HISTORY.launchDay;
  const to = addDays(today, -1);
  if (to < from) return { created: 0 };
  const have = new Set((await AnalyticsDailySnapshot.find({ day: { $gte: from, $lte: to } }, { day: 1 }).lean()).map((d) => d.day));
  const missing = dayList(from, to).filter((d) => !have.has(d));
  if (!missing.length) return { created: 0 };
  const coverage = await trackingCoverage();
  const facts = await dayFactsRange(missing[0], missing[missing.length - 1], { now, coverage });
  const docs = missing.map((day) => ({
    schemaVersion: SNAPSHOT_SCHEMA_VERSION,
    day,
    status: "final",
    source: "backfill",
    finalizedAt: now,
    report: null,
    dayFacts: facts.days.find((f) => f.day === day) || null,
    dayFactsAt: now,
    classSize: targetClassSize(),
    dataQuality: { tracking_coverage: coverage, note: "Backfilled from stored records after the fact; no point-in-time report exists for this day." },
  }));
  let created = 0;
  try {
    const res = await AnalyticsDailySnapshot.insertMany(docs, { ordered: false });
    created = res.length;
  } catch (err) {
    created = err.insertedDocs?.length ?? err.result?.insertedCount ?? 0; // duplicates from a concurrent run are skipped
  }
  return { created, days: missing.length };
}

// The evening job: finish the previous days, then today's snapshot
export async function runSnapshotJob({ source = "cron", now = new Date() } = {}) {
  const out = {};
  try {
    out.finalize = await finalizeDays({ now });
  } catch (err) {
    out.finalize = { error: clean(err) };
  }
  out.snapshot = await generateSnapshot({ source, now });
  return out;
}

// Next evening run, as an instant range
export function nextSnapshotWindow(now = new Date()) {
  const d = new Date(now);
  const start = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), SNAPSHOT_CRON.utcHour, 0, 0));
  if (start <= now) start.setUTCDate(start.getUTCDate() + 1);
  return { earliest: start, latest: new Date(+start + 59 * 60000 + 59000) };
}

// Day facts for [from, to], preferring the values stored in final snapshots (kept as recorded)
export async function factsWithStored(from, to, { now = new Date() } = {}) {
  const [stored, computed] = await Promise.all([AnalyticsDailySnapshot.find({ day: { $gte: from, $lte: to } }, { day: 1, status: 1, source: 1, dayFacts: 1 }).lean(), dayFactsRange(from, to, { now })]);
  const byDay = new Map(stored.map((s) => [s.day, s]));
  return {
    coverage: computed.coverage,
    days: computed.days.map((c) => {
      const s = byDay.get(c.day);
      if (s?.status === "final" && s.dayFacts) return { ...s.dayFacts, source: `snapshot:${s.source}` };
      return { ...c, source: "computed" };
    }),
  };
}
