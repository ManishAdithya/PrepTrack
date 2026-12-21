// External owner report: reporting credentials, access control, read-only behaviour, privacy,
// agreement with the owner dashboard, dates, snapshots, history, comparisons, MCP and Vercel.
// Runs against a throwaway in-memory MongoDB (mongodb-memory-server), never a real database.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";

let mongo, server, base, app;
let User, Material, Discussion, AnalyticsDevice, PushSubscription, PushDispatch, HealthCheck, ReportingCredential, ReportingAccessLog, Snap;
let snaps, report, auth, vercel, time;
const tokens = {};
const ids = {};
let reportToken = null;

const call = async (method, path, { token, body, headers = {}, https = true } = {}) => {
  const res = await fetch(base + path, {
    method,
    headers: { "content-type": "application/json", ...(https ? { "x-forwarded-proto": "https" } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* not json */
  }
  return { status: res.status, body: json, text, headers: res.headers };
};

before(async () => {
  mongo = await MongoMemoryServer.create();
  process.env.MONGO_URI = mongo.getUri("preptrack-report-test");
  process.env.JWT_SECRET = "test-secret-for-report";
  process.env.VERCEL = "1"; // no listener; also turns on "HTTPS only" and trust proxy
  process.env.ALLOWED_ROLL_FORMATS = "AM.EN.U4EEE24###";
  delete process.env.WEB_ANALYTICS_TOKEN;
  delete process.env.WEB_ANALYTICS_PROJECT_ID;
  ({ default: app } = await import("../server.js"));
  ({ default: User } = await import("../models/User.js"));
  ({ default: Material } = await import("../models/Material.js"));
  ({ default: Discussion } = await import("../models/Discussion.js"));
  ({ default: AnalyticsDevice } = await import("../models/AnalyticsDevice.js"));
  ({ default: PushSubscription } = await import("../models/PushSubscription.js"));
  ({ default: PushDispatch } = await import("../models/PushDispatch.js"));
  ({ default: HealthCheck } = await import("../models/HealthCheck.js"));
  ({ default: ReportingCredential } = await import("../models/ReportingCredential.js"));
  ({ default: ReportingAccessLog } = await import("../models/ReportingAccessLog.js"));
  ({ default: Snap } = await import("../models/AnalyticsDailySnapshot.js"));
  snaps = await import("../utils/reporting/snapshots.js");
  report = await import("../utils/reporting/report.js");
  auth = await import("../utils/reporting/auth.js");
  vercel = await import("../utils/reporting/vercel.js");
  time = await import("../utils/analytics/time.js");
  await mongoose.connect(process.env.MONGO_URI);
  await Promise.all(mongoose.modelNames().map((n) => mongoose.model(n).createIndexes()));
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}/api`;

  const mk = async (key, roll, extra = {}) => {
    const u = await User.create({ name: `Name${key}`, email: `${key}@secret-mail.test`, rollNumber: roll, branch: "EEE", batch: 2024, password: "x", ...extra });
    ids[key] = u._id;
    tokens[key] = jwt.sign({ id: u._id }, process.env.JWT_SECRET);
  };
  await mk("owner", "AM.EN.U4EEE24900", { isOwner: true });
  await mk("cr", "AM.EN.U4EEE24045", { role: "admin" });
  await mk("s1", "AM.EN.U4EEE24001");
  await mk("s2", "AM.EN.U4EEE24002");
});

after(async () => {
  server?.close();
  await mongoose.disconnect();
  await mongo?.stop();
});

const R = (path = "", opts = {}) => call("GET", `/analytics/owner-report${path}`, { token: reportToken, ...opts });

test("credentials are created by the owner only, and the token is shown once", async () => {
  assert.equal((await call("POST", "/owner/reporting/credentials", { body: {} })).status, 401);
  assert.equal((await call("POST", "/owner/reporting/credentials", { token: tokens.s1, body: {} })).status, 404);
  assert.equal((await call("POST", "/owner/reporting/credentials", { token: tokens.cr, body: {} })).status, 404);
  const made = await call("POST", "/owner/reporting/credentials", { token: tokens.owner, body: { name: "ChatGPT nightly" } });
  assert.equal(made.status, 201);
  reportToken = made.body.token;
  assert.match(reportToken, /^ptr_[A-Za-z0-9_-]{43}$/);
  // only the hash is stored, never the token
  const row = await ReportingCredential.findOne({}).lean();
  assert.notEqual(row.hash, reportToken);
  assert.equal(row.hash, auth.hashToken(reportToken));
  assert.ok(!JSON.stringify(row).includes(reportToken));
  // the status page never shows it again
  const st = await call("GET", "/owner/reporting", { token: tokens.owner });
  assert.equal(st.status, 200);
  assert.ok(!st.text.includes(reportToken));
  assert.equal(st.body.credentials[0].prefix, reportToken.slice(0, 10));
  assert.equal(st.body.status, "ready");
});

test("empty dataset: the report answers with nulls and statuses, not invented zeros", async () => {
  const res = await R();
  assert.equal(res.status, 200);
  const b = res.body;
  for (const k of ["metadata", "adoption", "engagement", "retention", "resources", "forum", "academic_activity", "pwa", "notifications", "technical_health", "intelligence", "vercel_analytics", "historical_comparison", "data_quality"]) assert.ok(b[k], k);
  assert.equal(b.metadata.timezone, "Asia/Kolkata");
  assert.equal(b.adoption.metrics.registered_students.value, 3); // owner excluded
  assert.equal(b.adoption.metrics.class_size.value, 50);
  assert.equal(b.retention.overall.day_1.status, "insufficient_data");
  assert.equal(b.retention.overall.day_1.exact_pct, null);
  assert.equal(b.notifications.metrics.click_through_rate_pct.value, null);
  assert.equal(b.intelligence.pyq_lens.metrics.analysis_requests.value, null);
  assert.equal(b.intelligence.pyq_lens.metrics.analysis_requests.status, "unavailable");
  assert.equal(b.vercel_analytics.status, "unavailable");
  assert.equal(b.historical_comparison.vs_reference_baseline.baseline.registered_students, 21);
});

test("unauthorised requests: 401 without a token, with a JWT, a bad token; 400 for a token in the URL; 403 over plain HTTP", async () => {
  auth._resetLimits();
  const none = await call("GET", "/analytics/owner-report");
  assert.equal(none.status, 401);
  assert.match(none.headers.get("www-authenticate"), /Bearer/);
  assert.equal((await call("GET", "/analytics/owner-report", { token: tokens.owner })).status, 401); // owner sign-in is not a reporting token
  assert.equal((await call("GET", "/analytics/owner-report", { token: tokens.s1 })).status, 401);
  assert.equal((await call("GET", "/analytics/owner-report", { token: "ptr_" + "A".repeat(43) })).status, 401);
  assert.equal((await call("GET", `/analytics/owner-report?token=${reportToken}`)).status, 400);
  assert.equal((await call("GET", "/analytics/owner-report?access_token=x", { token: reportToken })).status, 400);
  assert.equal((await R("", { https: false })).status, 403);
  // the reporting token never opens owner routes
  assert.equal((await call("GET", "/owner/analytics/summary", { token: reportToken })).status, 401);
  assert.equal((await call("GET", "/owner/reporting", { token: reportToken })).status, 401);
  // a token in the URL is never written to the access log
  const logs = await ReportingAccessLog.find({}).lean();
  assert.ok(logs.length > 0);
  assert.ok(!JSON.stringify(logs).includes(reportToken));
  assert.ok(logs.every((l) => !l.ip || /x$|…|unknown/.test(l.ip)));
  auth._resetLimits();
});

test("answers are no-store and read-only: no writes, other methods refused", async () => {
  const counts = async () => Promise.all([User.countDocuments(), Material.countDocuments(), Discussion.countDocuments(), HealthCheck.countDocuments(), PushSubscription.countDocuments()]);
  const beforeCounts = await counts();
  const res = await R("?period=30d");
  assert.equal(res.status, 200);
  assert.match(res.headers.get("cache-control"), /no-store/);
  await R("/latest");
  await R("/history?days=3");
  for (const m of ["POST", "PUT", "PATCH", "DELETE"]) assert.equal((await call(m, "/analytics/owner-report", { token: reportToken, body: { x: 1 } })).status, 405, m);
  assert.equal((await call("DELETE", "/analytics/owner-report/history", { token: reportToken })).status, 405);
  assert.deepEqual(await counts(), beforeCounts); // nothing written, not even a health-check row
});

test("seeded activity: emojis, PWA inference, push acceptance and dashboard agreement", async () => {
  const now = new Date();
  await Material.create([
    { title: "Notes 1", branch: "EEE", batch: 2024, type: "note", uploadedBy: "x", uploaderId: ids.s1, releaseDate: now, fileUrl: "https://drive.google.com/x", isLink: true, status: "approved", upvotes: [ids.s2] },
    { title: "PYQ 1", branch: "EEE", batch: 2024, type: "pyq", uploadedBy: "x", uploaderId: ids.s2, releaseDate: now, fileUrl: "https://x.test/a.pdf", status: "pending" },
  ]);
  await Discussion.create({
    title: "Secret thread title",
    body: "private body",
    author: "Names1",
    authorId: ids.s1,
    branch: "EEE",
    batch: 2024,
    reactions: [
      { userId: ids.s2, name: "Names2", emoji: ":pt-topper:" },
      { userId: ids.owner, name: "Admin", emoji: "🔥" }, // owner: never counted
    ],
    comments: [{ author: "Namecr", authorId: ids.cr, text: "private reply", reactions: [{ userId: ids.s1, emoji: "👍" }] }],
  });
  // s1: a legacy-estimated install only; s2: a push subscription but no install (must not count as an install)
  await AnalyticsDevice.create({ deviceId: "legacy-sub-1", userId: ids.s1, platform: "android", browser: "Chrome", legacy: true, install: { firstDetectedAt: now, source: "legacy-push-label" } });
  await PushSubscription.create({ userId: ids.s2, endpoint: "https://push.example/s2", keys: { p256dh: "p", auth: "a" }, branch: "EEE", batch: 2024 });
  await PushDispatch.create({ kind: "announcement", attempted: 4, accepted: 3, failed: 1, clicks: 1, students: 2 });

  // the dashboard first: in production its one-time history backfill has already run (the report never runs it)
  const [sum, ad, ret, ov] = await Promise.all(["summary?range=7d", "adoption?range=7d", "retention?range=7d"].map((p) => call("GET", `/owner/analytics/${p}`, { token: tokens.owner })).concat(call("GET", "/owner/overview", { token: tokens.owner })));
  const b = (await R("?period=7d")).body;
  // forum + reactions
  assert.equal(b.forum.metrics.total_threads.value, 1);
  assert.equal(b.forum.metrics.total_replies.value, 1);
  assert.equal(b.forum.reactions.total.value, 2);
  assert.equal(b.forum.reactions.unique_students_using_exclusive_emojis.value, 1);
  assert.equal(b.forum.reactions.exclusive_by_emoji.topper, 1);
  assert.equal(b.forum.reactions.on_threads.value, 1);
  assert.equal(b.forum.reactions.on_replies.value, 1);
  assert.equal(b.forum.reactions.students_reacting_without_posting.value, 1); // s2 reacted, never posted
  // PWA: legacy estimate is inferred; a subscription is not an install
  assert.equal(b.pwa.metrics.students_with_app.value, 1);
  assert.equal(b.pwa.metrics.confirmed_installation_students.value, 0);
  assert.equal(b.pwa.metrics.legacy_estimate_devices.value, 1);
  assert.equal(b.pwa.metrics.legacy_estimate_devices.status, "inferred");
  // push: acceptance is not delivery
  assert.equal(b.notifications.metrics.device_delivery_attempts.value, 4);
  assert.equal(b.notifications.metrics.push_service_acceptances.value, 3);
  assert.match(b.notifications.definitions.accepted, /not confirmed delivery/);
  assert.equal(b.notifications.metrics.subscribed_students.value, 1);
  // resources
  assert.equal(b.resources.metrics.total_uploads.value, 2);
  assert.equal(b.resources.metrics.approved.value, 1);
  assert.equal(b.resources.metrics.helpful_votes.value, 1);

  // the same numbers as the owner dashboard for the same period
  assert.equal(b.engagement.metrics.dau.value, sum.body.stickiness.dau);
  assert.equal(b.engagement.metrics.wau.value, sum.body.stickiness.wau);
  assert.equal(b.adoption.metrics.registered_students.value, sum.body.registered.total);
  assert.equal(b.adoption.metrics.class_adoption_pct.value, sum.body.registered.ofClassPct);
  assert.equal(b.resources.metrics.uploads_in_period.value, sum.body.uploads.value);
  assert.equal(b.pwa.metrics.students_with_app.value, ad.body.pwa.uniqueStudents);
  assert.equal(b.notifications.metrics.acceptance_pct.value, ad.body.push.delivery.acceptancePct);
  assert.equal(b.engagement.metrics.returning_in_period.value, ret.body.period.returning.value);
  assert.equal(b.resources.metrics.total_uploads.value, ov.body.content.total);
  assert.equal(b.forum.metrics.unanswered_threads.value, ov.body.forum.unanswered);

  // privacy: nothing that identifies a student, and no message text
  const text = JSON.stringify(b);
  for (const secret of ["Names1", "Names2", "Namecr", "secret-mail", "AM.EN.U4", "Secret thread title", "private body", "private reply", "push.example", String(ids.s1), String(ids.s2)]) assert.ok(!text.includes(secret), secret);
});

test("dates: IST boundaries, invalid and future dates, conflicting parameters", async () => {
  auth._resetLimits();
  // 18:31 UTC on 9 Dec is already 10 Dec in India
  const now = new Date("2026-12-09T18:31:00Z");
  assert.equal(time.istDay(now), "2026-12-10");
  assert.equal(report.resolvePeriod({ date: "2026-12-10" }, now).label, "today");
  assert.ok(report.resolvePeriod({ date: "2026-12-11" }, now).error);
  const past = report.resolvePeriod({ date: "2026-12-01" }, now).r;
  assert.equal(past.start.toISOString(), "2026-11-30T18:30:00.000Z");
  assert.equal(past.end.toISOString(), "2026-12-01T18:29:59.999Z");
  assert.ok(report.resolvePeriod({ from: "2026-12-05", to: "2026-12-01" }, now).error);
  assert.ok(report.resolvePeriod({ period: "7d", date: "2026-12-01" }, now).error);
  assert.ok(report.resolvePeriod({ from: "2026-12-01" }, now).error);
  for (const q of ["?date=2026-02-30", "?date=12-01-2026", "?period=1y", "?date=2999-01-01", "?from=2026-12-02&to=2026-12-01", "?period=7d&date=2026-12-01", "?from=2024-01-01&to=2026-12-01"])
    assert.equal((await R(q)).status, 400, q);
  const custom = await R(`?from=${time.addDays(time.istDay(), -2)}&to=${time.istDay()}`);
  assert.equal(custom.status, 200);
  assert.equal(custom.body.metadata.window.days, 3);
  const todayRep = await R(`?date=${time.istDay()}`);
  assert.equal(todayRep.body.metadata.period, "today");
  assert.equal(todayRep.body.historical_comparison.day, time.istDay());
  // a past date compares that day (not today) with the day before and a week before
  const pastDay = time.addDays(time.istDay(), -5);
  const pastRep = await R(`?date=${pastDay}`);
  const hc = pastRep.body.historical_comparison;
  assert.equal(hc.day, pastDay);
  assert.deepEqual(hc.compared_with, { previous_day: time.addDays(pastDay, -1), same_day_last_week: time.addDays(pastDay, -7) });
  assert.deepEqual(hc.moving_average_7d.window, { start_day: time.addDays(pastDay, -7), end_day: time.addDays(pastDay, -1) });
  assert.equal(hc.history.at(-1).day, pastDay);
  assert.ok(!hc.note.startsWith("Today"));
  // a past custom window compares its last day
  const pastTo = time.addDays(time.istDay(), -3);
  assert.equal((await R(`?from=${time.addDays(pastTo, -2)}&to=${pastTo}`)).body.historical_comparison.day, pastTo);
});

test("percentages never divide by zero; rates change in percentage points", () => {
  assert.deepEqual(report.change(5, 0).percent, null);
  assert.match(report.change(5, 0).note, /not defined/);
  assert.equal(report.change(0, 0).percent, null);
  assert.equal(report.change(6, 4).percent, 50);
  assert.equal(report.change(52, 42, { rate: true }).percentage_points, 10);
  assert.equal(report.change(52, 42, { rate: true }).percent, null);
  assert.equal(report.change(null, 3).status, "unavailable");
  assert.equal(report.M(null).status, "unavailable");
  assert.equal(report.M(0).status, "available");
});

test("snapshots: one per day, provisional then final, never overwritten, concurrent runs skip", async () => {
  const day = time.istDay();
  const [a, b] = await Promise.all([snaps.generateSnapshot({ source: "manual" }), snaps.generateSnapshot({ source: "cron" })]);
  assert.equal([a, b].filter((x) => x.skipped === "in_progress").length, 1);
  assert.equal(await Snap.countDocuments({ day }), 1);
  let doc = await Snap.findOne({ day }).lean();
  assert.equal(doc.status, "provisional");
  assert.ok(doc.report.adoption);
  assert.equal(doc.report.engagement.history, undefined); // compact
  assert.equal(doc.schemaVersion, 1);
  // retry: runs again and updates the provisional snapshot (still one row)
  const again = await snaps.generateSnapshot({ source: "manual" });
  assert.equal(again.status, "provisional");
  assert.equal(await Snap.countDocuments({ day }), 1);
  // a held lock makes a second run skip; an expired lock lets it proceed
  await Snap.updateOne({ day }, { $set: { lockUntil: new Date(Date.now() + 60000) } });
  assert.equal((await snaps.generateSnapshot({})).skipped, "in_progress");
  await Snap.updateOne({ day }, { $set: { lockUntil: new Date(Date.now() - 1000) } });
  assert.equal((await snaps.generateSnapshot({})).status, "provisional");

  // after midnight: finalised with full-day facts, and then never changed
  const tomorrow = new Date(Date.now() + 86400000);
  const fin = await snaps.finalizeDays({ now: tomorrow, daysBack: 1 });
  assert.deepEqual(fin.finalized, [day]);
  doc = await Snap.findOne({ day }).lean();
  assert.equal(doc.status, "final");
  assert.ok(doc.report); // the evening report is kept
  const frozen = JSON.stringify(doc.dayFacts);
  assert.equal((await snaps.generateSnapshot({ source: "manual" })).skipped, "already_final");
  assert.deepEqual((await snaps.finalizeDays({ now: tomorrow, daysBack: 1 })).finalized, []);
  assert.equal(JSON.stringify((await Snap.findOne({ day }).lean()).dayFacts), frozen);
  await Snap.deleteMany({});
});

test("backfill fills only days without a snapshot, from records, with no report", async () => {
  const yesterday = time.addDays(time.istDay(), -1);
  await Snap.create({ schemaVersion: 1, day: yesterday, status: "final", source: "cron", report: { kept: true }, dayFacts: { day: yesterday, registrations: 99 } });
  const out = await snaps.backfillSnapshots();
  assert.ok(out.created >= 1);
  const kept = await Snap.findOne({ day: yesterday }).lean();
  assert.equal(kept.dayFacts.registrations, 99); // preserved as recorded
  const filled = await Snap.findOne({ source: "backfill" }).lean();
  assert.equal(filled.report, null);
  assert.equal(filled.status, "final");
  assert.equal((await snaps.backfillSnapshots()).created, 0); // idempotent
  await Snap.deleteMany({});
});

test("history and compare endpoints", async () => {
  auth._resetLimits();
  assert.equal((await R("/history?days=0")).status, 400);
  assert.equal((await R("/history?days=abc")).status, 400);
  assert.equal((await R("/history?days=999")).status, 400);
  const h = await R("/history?days=7");
  assert.equal(h.status, 200);
  assert.equal(h.body.days.length, 7);
  assert.equal(h.body.days[6].day, time.istDay());
  assert.equal(h.body.days[6].snapshot.status, "none");
  assert.equal(h.body.reference_baseline.status, "manual_reference");

  assert.equal((await R("/compare")).status, 400);
  assert.equal((await R(`/compare?from=${time.istDay()}&to=${time.addDays(time.istDay(), -1)}`)).status, 400);
  const c = await R(`/compare?from=${time.addDays(time.istDay(), -6)}&to=${time.istDay()}`);
  assert.equal(c.status, 200);
  assert.ok(c.body.window_vs_previous.totals.uploads);
  assert.equal(c.body.window_vs_previous.totals.uploads.previous, 0);
  assert.equal(c.body.window_vs_previous.totals.uploads.percent, null); // previous 0: no percentage
  assert.equal(c.body.day_vs_day.headline.status, "unavailable"); // no snapshots stored
  assert.equal(c.body.trend.length, 7);
});

test("MCP: four read-only tools over JSON-RPC, same token", async () => {
  auth._resetLimits();
  const rpc = (body, token = reportToken) => call("POST", "/analytics/owner-report/mcp", { token, body });
  assert.equal((await rpc({ jsonrpc: "2.0", id: 1, method: "tools/list" }, null)).status, 401);
  const init = await rpc({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } } });
  assert.equal(init.body.result.protocolVersion, "2025-06-18");
  assert.equal((await rpc({ jsonrpc: "2.0", method: "notifications/initialized" })).status, 202);
  const list = await rpc({ jsonrpc: "2.0", id: 2, method: "tools/list" });
  assert.deepEqual(list.body.result.tools.map((t) => t.name).sort(), ["compare_analytics_periods", "get_analytics_for_date", "get_analytics_history", "get_latest_analytics"]);
  assert.ok(list.body.result.tools.every((t) => t.annotations.readOnlyHint && !t.annotations.destructiveHint));
  const hist = await rpc({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "get_analytics_history", arguments: { days: 3 } } });
  assert.equal(hist.body.result.isError, false);
  assert.equal(hist.body.result.structuredContent.days.length, 3);
  const latest = await rpc({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "get_latest_analytics", arguments: {} } });
  assert.ok(JSON.parse(latest.body.result.content[0].text).adoption);
  const badDate = await rpc({ jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "get_analytics_for_date", arguments: { date: "nope" } } });
  assert.equal(badDate.body.result.isError, true);
  assert.equal((await rpc({ jsonrpc: "2.0", id: 6, method: "tools/call", params: { name: "drop_database", arguments: {} } })).body.error.code, -32602);
  assert.equal((await rpc({ jsonrpc: "2.0", id: 7, method: "resources/list" })).body.error.code, -32601);
  assert.equal((await call("GET", "/analytics/owner-report/mcp", { token: reportToken })).status, 405);
});

test("rate limiting: per-token burst and per-address failed attempts", async () => {
  auth._resetLimits();
  process.env.REPORTING_RATE_LIMIT_PER_MINUTE = "2";
  assert.equal((await R("/history?days=1")).status, 200);
  assert.equal((await R("/history?days=1")).status, 200);
  const limited = await R("/history?days=1");
  assert.equal(limited.status, 429);
  assert.ok(limited.headers.get("retry-after"));
  delete process.env.REPORTING_RATE_LIMIT_PER_MINUTE;
  auth._resetLimits();
  process.env.REPORTING_AUTH_FAILURES_PER_15_MIN = "3";
  for (let i = 0; i < 3; i++) assert.equal((await call("GET", "/analytics/owner-report", { token: "ptr_" + "B".repeat(43) })).status, 401);
  assert.equal((await R("/history?days=1")).status, 429); // even a good token, from that address, for a while
  delete process.env.REPORTING_AUTH_FAILURES_PER_15_MIN;
  auth._resetLimits();
});

test("rotation, revocation and expiry", async () => {
  auth._resetLimits();
  const id = (await ReportingCredential.findOne({ hash: auth.hashToken(reportToken) }).lean())._id;
  const rot = await call("POST", `/owner/reporting/credentials/${id}/rotate`, { token: tokens.owner });
  assert.equal(rot.status, 201);
  assert.equal((await R("/history?days=1")).status, 401); // the old token stops at once
  reportToken = rot.body.token;
  assert.equal((await R("/history?days=1")).status, 200);
  // expiry
  const newId = rot.body.credential.id;
  await ReportingCredential.updateOne({ _id: newId }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
  assert.equal((await R("/history?days=1")).status, 401);
  await ReportingCredential.updateOne({ _id: newId }, { $set: { expiresAt: null } });
  assert.equal((await R("/history?days=1")).status, 200);
  // revocation (students can't)
  assert.equal((await call("DELETE", `/owner/reporting/credentials/${newId}`, { token: tokens.s1 })).status, 404);
  assert.equal((await call("DELETE", `/owner/reporting/credentials/${newId}`, { token: tokens.owner })).status, 200);
  assert.equal((await R("/history?days=1")).status, 401);
  // at most 3 active credentials
  for (let i = 0; i < 3; i++) assert.equal((await call("POST", "/owner/reporting/credentials", { token: tokens.owner, body: {} })).status, 201);
  assert.equal((await call("POST", "/owner/reporting/credentials", { token: tokens.owner, body: {} })).status, 400);
  auth._resetLimits();
});

test("owner downloads: JSON report, history CSV and OpenAPI; students refused", async () => {
  assert.equal((await call("GET", "/owner/reporting/report.json?period=7d", { token: tokens.s1 })).status, 404);
  const j = await call("GET", "/owner/reporting/report.json?period=7d", { token: tokens.owner });
  assert.equal(j.status, 200);
  assert.match(j.headers.get("content-disposition"), /attachment/);
  const csv = await call("GET", "/owner/reporting/history.csv?days=5", { token: tokens.owner });
  assert.equal(csv.status, 200);
  assert.equal(csv.text.split("\n").length, 6);
  assert.match(csv.text.split("\n")[0], /^day,snapshot_status/);
  const spec = await call("GET", "/owner/reporting/openapi.json", { token: tokens.owner });
  assert.equal(spec.body.openapi, "3.1.0");
  assert.ok(spec.body.paths["/api/analytics/owner-report/compare"]);
  const snap = await call("POST", "/owner/reporting/snapshot", { token: tokens.owner });
  assert.equal(snap.body.snapshot.status, "provisional");
  assert.equal((await call("POST", "/owner/reporting/snapshot", { token: tokens.cr })).status, 404);
});

test("Vercel Web Analytics: unavailable when off or refused; mapped from the official API when on", async () => {
  vercel._resetVercelCache();
  assert.equal((await vercel.vercelAnalytics()).status, "unavailable");
  process.env.WEB_ANALYTICS_TOKEN = "test-token";
  process.env.WEB_ANALYTICS_PROJECT_ID = "prj_test";
  const seen = [];
  const fake = async (url, opts) => {
    seen.push({ url: String(url), auth: opts.headers.Authorization });
    const u = new URL(url);
    const by = u.searchParams.get("by");
    const data = u.pathname.endsWith("/count")
      ? { pageviews: 120, visitors: 40 }
      : by === "day"
        ? [{ timestamp: "2026-12-08T00:00:00.000Z", pageviews: 50, visitors: 20 }]
        : by === "referrerHostname"
          ? [{ referrerHostname: "www.google.com", pageviews: 5 }, { referrerHostname: "", pageviews: 30 }, { referrerHostname: "web.whatsapp.com", pageviews: 7 }]
          : by === "requestPath"
            ? [{ requestPath: "/dashboard", pageviews: 60, visitors: 25 }]
            : [{ [by]: "x", pageviews: 1, visitors: 1 }];
    return { ok: true, status: 200, json: async () => ({ version: 1, data }) };
  };
  const v = await vercel.vercelAnalytics({ fetchImpl: fake });
  assert.equal(v.status, "available");
  assert.equal(v.last_7_days.visitors, 40);
  assert.equal(v.last_7_days.page_views_per_visitor, 3);
  assert.equal(v.bounce_rate.value, null);
  assert.equal(v.referrer_categories.search, 5);
  assert.equal(v.referrer_categories.direct, 30);
  assert.equal(v.referrer_categories.social, 7);
  assert.equal(v.top_pages[0].path, "/dashboard");
  assert.ok(seen.every((s) => s.url.startsWith("https://api.vercel.com/v1/query/web-analytics/visits/") && s.auth === "Bearer test-token"));
  assert.ok(seen.every((s) => !s.url.includes("test-token")));
  vercel._resetVercelCache();
  const refused = await vercel.vercelAnalytics({ fetchImpl: async () => ({ ok: false, status: 403, json: async () => ({}) }) });
  assert.equal(refused.status, "unavailable");
  assert.match(refused.reason, /refused/);
  delete process.env.WEB_ANALYTICS_TOKEN;
  delete process.env.WEB_ANALYTICS_PROJECT_ID;
  vercel._resetVercelCache();
});
