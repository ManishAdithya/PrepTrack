// The four read-only questions an external assistant can ask: the report for a window, the latest
// report, the daily history and a comparison between two dates. Used by the REST endpoints and by
// the MCP tools, so both answer the same way. Each returns { status, body }.
import AnalyticsDailySnapshot from "../../models/AnalyticsDailySnapshot.js";
import { istDay, addDays, rangeFor, parseDay, daysBetween } from "../analytics/time.js";
import { summaryData } from "../../controllers/ownerAnalyticsController.js";
import { targetClassSize } from "../../config/analytics.js";
import { buildOwnerReport, resolvePeriod, change, REFERENCE_BASELINE, SCHEMA_VERSION, EARLIEST_DAY, MAX_SPAN_DAYS } from "./report.js";
import { DAY_FACT_KEYS } from "./dayFacts.js";
import { factsWithStored } from "./snapshots.js";

const bad = (message) => ({ status: 400, body: { error: "bad_request", message } });

async function latestSnapshotInfo() {
  const s = await AnalyticsDailySnapshot.findOne({ report: { $ne: null } }, { day: 1, status: 1, generatedAt: 1, finalizedAt: 1, source: 1 }).sort({ day: -1 }).lean();
  return s ? { day: s.day, status: s.status, source: s.source, generated_at: s.generatedAt || null, finalized_at: s.finalizedAt || null } : null;
}

export async function reportFor(query, { now = new Date(), compact = false } = {}) {
  const { r, label, error } = resolvePeriod(query, now);
  if (error) return bad(error);
  const [report, snap] = await Promise.all([buildOwnerReport({ r, label, now, compact }), latestSnapshotInfo()]);
  report.metadata.latest_snapshot = snap;
  return { status: 200, body: report };
}

export async function latest({ now = new Date(), compact = false } = {}) {
  const res = await reportFor({ date: istDay(now) }, { now, compact });
  if (res.status === 200) res.body.metadata.note = "The latest report: today so far (India time), computed now. Stored snapshots are under /history.";
  return res;
}

// One day: today -> the latest report; a past day -> its stored snapshot when there is one (as it was
// recorded), otherwise the report for that day's window computed now, marked as such.
export async function forDate(date, { now = new Date() } = {}) {
  const d = parseDay(date);
  if (!d) return bad("date must be a date written as YYYY-MM-DD.");
  if (d === istDay(now)) return latest({ now, compact: true });
  const snap = await AnalyticsDailySnapshot.findOne({ day: d }, { lockUntil: 0, attempts: 0 }).lean();
  if (snap?.report) {
    return {
      status: 200,
      body: { ...snap.report, metadata: { ...snap.report.metadata, source: "snapshot", snapshot: { day: snap.day, status: snap.status, source: snap.source, generated_at: snap.generatedAt, finalized_at: snap.finalizedAt || null } }, day_facts: snap.dayFacts },
    };
  }
  const res = await reportFor({ date: d }, { now, compact: true });
  if (res.status === 200) {
    res.body.metadata.note = "No evening snapshot was stored for this day. Window metrics cover that day; point-in-time metrics describe now.";
    res.body.day_facts = snap?.dayFacts || null;
    res.body.metadata.snapshot = snap ? { day: snap.day, status: snap.status, source: snap.source } : null;
  }
  return res;
}

// A day's stored figures, headline numbers from its report when one was stored
function headline(report) {
  if (!report) return null;
  const v = (sec, k) => report[sec]?.metrics?.[k]?.value ?? null;
  return {
    registered_students: v("adoption", "registered_students"),
    class_adoption_pct: v("adoption", "class_adoption_pct"),
    dau: v("engagement", "dau"),
    wau: v("engagement", "wau"),
    mau: v("engagement", "mau"),
    dau_wau_pct: v("engagement", "dau_wau_pct"),
    meaningful_today: v("engagement", "meaningful_today"),
    total_uploads: v("resources", "total_uploads"),
    approved_resources: v("resources", "approved"),
    total_threads: v("forum", "total_threads"),
    total_replies: v("forum", "total_replies"),
    students_with_app: v("pwa", "students_with_app"),
    subscribed_students: v("notifications", "subscribed_students"),
    average_readership_pct: v("academic_activity", "average_readership_pct"),
    technical_status: report.technical_health?.status ?? null,
  };
}
const RATE_KEYS = new Set(["class_adoption_pct", "dau_wau_pct", "average_readership_pct"]);

export async function history(query, { now = new Date() } = {}) {
  const raw = query.days ?? "30";
  const days = Number(raw);
  if (!/^\d+$/.test(String(raw)) || days < 1 || days > MAX_SPAN_DAYS) return bad(`days must be a whole number from 1 to ${MAX_SPAN_DAYS}.`);
  const today = istDay(now);
  const from = addDays(today, -(days - 1));
  const [rows, facts] = await Promise.all([
    AnalyticsDailySnapshot.find({ day: { $gte: from, $lte: today } }, { day: 1, status: 1, source: 1, generatedAt: 1, finalizedAt: 1, report: 1, lastError: 1 }).sort({ day: 1 }).lean(),
    factsWithStored(from, today, { now }),
  ]);
  const byDay = new Map(rows.map((r) => [r.day, r]));
  return {
    status: 200,
    body: {
      schema_version: SCHEMA_VERSION,
      metadata: { generated_at: now.toISOString(), timezone: "Asia/Kolkata", window: { start_day: from, end_day: today, days }, stored_snapshots: rows.length },
      definitions: {
        status: "provisional: taken during the day (about 10 PM); final: the day is over and its facts cover the whole day; none: no snapshot was stored (facts computed now from records).",
        source: "cron, manual, backfill (facts recomputed later from records), recovered (finalised without an evening snapshot), computed (not stored).",
        snapshot: "Point-in-time headline numbers exist only for days with an evening snapshot.",
      },
      days: facts.days.map((f) => {
        const s = byDay.get(f.day);
        return {
          day: f.day,
          snapshot: s ? { status: s.status, source: s.source, generated_at: s.generatedAt || null, finalized_at: s.finalizedAt || null, failed: s.status === "failed" } : { status: "none" },
          headline: headline(s?.report),
          facts: Object.fromEntries(DAY_FACT_KEYS.map((k) => [k, f[k] ?? null])),
          facts_source: f.source,
          complete_day: f.day < today,
          lower_bound: !!f.lower_bound,
        };
      }),
      reference_baseline: REFERENCE_BASELINE,
      tracking_coverage: facts.coverage,
    },
  };
}

const FLOW = ["registrations", "uploads", "threads", "replies", "reactions", "announcements", "feedback", "notifications_sent", "push_attempted", "push_accepted", "push_clicks", "new_installs", "new_push_subscriptions", "api_requests", "api_5xx", "sign_ins", "failed_sign_ins", "material_opens"];
const sumOf = (list, k) => (list.some((f) => f[k] == null) ? null : list.reduce((t, f) => t + f[k], 0));
const avgOf = (list, k) => {
  const v = list.map((f) => f[k]).filter((x) => x != null);
  return v.length === list.length && v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null;
};

export async function compareDates(query, { now = new Date() } = {}) {
  const today = istDay(now);
  const from = parseDay(query.from);
  const to = parseDay(query.to);
  if (!from || !to) return bad("from and to are required, as YYYY-MM-DD dates.");
  if (from > to) return bad("from must not be after to.");
  if (to > today) return bad(`to is in the future (today is ${today} in India time).`);
  if (from < EARLIEST_DAY) return bad(`from is before ${EARLIEST_DAY}.`);
  const span = daysBetween(from, to) + 1;
  if (span > MAX_SPAN_DAYS) return bad(`The window can be at most ${MAX_SPAN_DAYS} days.`);
  const prevFrom = addDays(from, -span);
  const maFrom = addDays(from, -6);
  const factsFrom = prevFrom < maFrom ? prevFrom : maFrom;

  const r = rangeFor(from, to, now);
  const [facts, period, snaps] = await Promise.all([
    factsWithStored(factsFrom, to, { now }),
    summaryData(r, { readOnly: true }),
    AnalyticsDailySnapshot.find({ day: { $in: [from, to] } }, { day: 1, status: 1, report: 1 }).lean(),
  ]);
  const byDay = new Map(facts.days.map((f) => [f.day, f]));
  const a = byDay.get(from);
  const b = byDay.get(to);
  const cur = facts.days.filter((f) => f.day >= from && f.day <= to);
  const prev = facts.days.filter((f) => f.day >= prevFrom && f.day < from);
  const ha = headline(snaps.find((s) => s.day === from)?.report);
  const hb = headline(snaps.find((s) => s.day === to)?.report);
  const flowCmp = Object.fromEntries(FLOW.map((k) => [k, change(sumOf(cur, k), prev.length === span ? sumOf(prev, k) : null)]));
  const avgCmp = Object.fromEntries(["active_students", "meaningful_students", "wau", "mau"].map((k) => [k, change(avgOf(cur, k), prev.length === span ? avgOf(prev, k) : null)]));
  const moving = ["active_students", "meaningful_students", "uploads", "replies", "reactions", "material_opens", "api_requests"];
  const ma = cur.map((f) => {
    const win = facts.days.filter((x) => x.day > addDays(f.day, -7) && x.day <= f.day);
    return { day: f.day, ...Object.fromEntries(moving.map((k) => [k, win.length === 7 ? avgOf(win, k) : null])) };
  });
  const cmpP = (k) => change(period[k]?.value ?? null, period[k]?.previous ?? null);
  const bl = REFERENCE_BASELINE;

  return {
    status: 200,
    body: {
      schema_version: SCHEMA_VERSION,
      metadata: {
        generated_at: now.toISOString(),
        timezone: "Asia/Kolkata",
        from,
        to,
        window_days: span,
        previous_window: { start_day: prevFrom, end_day: addDays(from, -1) },
        rules: "Counts change in absolute numbers and percent; rates (…_pct) change in percentage points. Percent change is null when the earlier value is 0.",
      },
      day_vs_day: {
        note: `${to} compared with ${from}. Day facts are full days except today.`,
        facts: a && b ? Object.fromEntries(DAY_FACT_KEYS.filter((k) => k !== "api_p95_ms").map((k) => [k, change(b[k] ?? null, a[k] ?? null)])) : null,
        headline:
          ha && hb
            ? Object.fromEntries(Object.keys(hb).filter((k) => k !== "technical_status").map((k) => [k, change(hb[k], ha[k], { rate: RATE_KEYS.has(k) })]))
            : { status: "unavailable", reason: "Point-in-time headline numbers need an evening snapshot on both days." },
      },
      window_vs_previous: {
        note: "Sums of daily counts (and daily averages of active students) over the window vs the same number of days just before it.",
        totals: flowCmp,
        daily_averages: avgCmp,
        distinct_students: {
          note: "Distinct students over the whole window (same calculation as the owner dashboard).",
          active: cmpP("active"),
          meaningful: cmpP("meaningful"),
          returning: cmpP("returning"),
          newly_active: cmpP("newlyActive"),
        },
      },
      moving_average_7d: ma,
      vs_reference_baseline: {
        baseline: bl,
        registered_students: change(b?.registered_total ?? null, bl.registered_students),
        daily_active_students: change(b?.active_students ?? null, bl.daily_active_students),
        weekly_active_students: change(b?.wau ?? null, bl.weekly_active_students),
        resource_uploads: change(b?.uploads_total ?? null, bl.resource_uploads),
        class_adoption_pct: change(b?.registered_total != null ? Math.round((b.registered_total / targetClassSize()) * 1000) / 10 : null, bl.class_adoption_pct, { rate: true }),
      },
      trend: cur,
      tracking_coverage: facts.coverage,
    },
  };
}
