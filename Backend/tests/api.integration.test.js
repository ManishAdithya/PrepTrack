// End-to-end checks against a throwaway in-memory MongoDB (mongodb-memory-server):
// owner-only access, empty database, devices, subscriptions, expiry, clicks and retention.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import webpush from "web-push";

let mongo, server, base, app;
let User, PushSubscription, AnalyticsDevice, PushDispatch, Activity, StudentEngagement, MetricBucket, pushTo;
const tokens = {};
const ids = {};

const call = async (method, path, { token, body, ua } = {}) => {
  const res = await fetch(base + path, {
    method,
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}), ...(ua ? { "user-agent": ua } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* empty */
  }
  return { status: res.status, body: json };
};

before(async () => {
  mongo = await MongoMemoryServer.create();
  process.env.MONGO_URI = mongo.getUri("preptrack-test");
  process.env.JWT_SECRET = "test-secret-for-analytics";
  process.env.VERCEL = "1"; // don't start the normal listener
  process.env.ALLOWED_ROLL_FORMATS = "AM.EN.U4EEE24###";
  const keys = webpush.generateVAPIDKeys();
  process.env.VAPID_PUBLIC_KEY = keys.publicKey;
  process.env.VAPID_PRIVATE_KEY = keys.privateKey;
  ({ default: app } = await import("../server.js"));
  ({ default: User } = await import("../models/User.js"));
  ({ default: PushSubscription } = await import("../models/PushSubscription.js"));
  ({ default: AnalyticsDevice } = await import("../models/AnalyticsDevice.js"));
  ({ default: PushDispatch } = await import("../models/PushDispatch.js"));
  ({ default: Activity } = await import("../models/Activity.js"));
  ({ default: StudentEngagement } = await import("../models/StudentEngagement.js"));
  ({ default: MetricBucket } = await import("../models/MetricBucket.js"));
  ({ pushTo } = await import("../utils/push.js"));
  await mongoose.connect(process.env.MONGO_URI);
  await Promise.all(mongoose.modelNames().map((n) => mongoose.model(n).createIndexes()));
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}/api`;

  const mk = async (key, roll, extra = {}) => {
    const u = await User.create({ name: key, email: `${key}@x.test`, rollNumber: roll, branch: "EEE", batch: 2024, password: "x", ...extra });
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

const ANALYTICS = ["summary", "adoption", "retention", "health"];

test("analytics endpoints: no token 401, students and CRs 404", async () => {
  for (const p of ANALYTICS) {
    assert.equal((await call("GET", `/owner/analytics/${p}`)).status, 401);
    assert.equal((await call("GET", `/owner/analytics/${p}`, { token: tokens.s1 })).status, 404);
    assert.equal((await call("GET", `/owner/analytics/${p}`, { token: tokens.cr })).status, 404);
  }
  assert.equal((await call("POST", "/owner/analytics/backfill", { token: tokens.s1 })).status, 404);
  const forged = jwt.sign({ id: ids.owner }, "wrong-secret");
  assert.equal((await call("GET", "/owner/analytics/summary", { token: forged })).status, 401);
});

test("empty database: owner gets no-data answers, not zeros dressed as rates", async () => {
  for (const p of ANALYTICS) assert.equal((await call("GET", `/owner/analytics/${p}?range=7d`, { token: tokens.owner })).status, 200, p);
  const r = (await call("GET", "/owner/analytics/retention?range=all", { token: tokens.owner })).body;
  assert.equal(r.registered, 3); // CR + 2 students, owner excluded
  assert.equal(r.cohorts.overall[1].exact, null); // registered today: Not enough data
  const a = (await call("GET", "/owner/analytics/adoption", { token: tokens.owner })).body;
  assert.equal(a.pwa.uniqueStudents, 0);
  assert.equal(a.push.delivery.acceptancePct, null);
  assert.equal(a.push.delivery.ctrPct, null);
  const h = (await call("GET", "/owner/analytics/health?range=today", { token: tokens.owner })).body;
  assert.ok(["unknown", "healthy", "degraded", "critical"].includes(h.overall.status));
  assert.equal(h.components.find((c) => c.key === "cron").status, "unknown"); // no scheduled check yet
  assert.equal(h.database.connected, true);
  const s = (await call("GET", "/owner/analytics/summary?range=today", { token: tokens.owner })).body;
  assert.equal(s.targetClassSize, 50);
  assert.equal(s.baseline.registered, 21);
  // the semester-start panel's "now" uploads: all uploads ever, the same number as the overview
  const ov = (await call("GET", "/owner/overview", { token: tokens.owner })).body;
  assert.equal(typeof s.uploadsTotal, "number");
  assert.equal(s.uploadsTotal, ov.content.total);
});

test("PWA devices: inferred vs confirmed, several devices per student, owner excluded", async () => {
  const android = "Mozilla/5.0 (Linux; Android 14) Chrome/131.0 Mobile Safari/537.36";
  const desktop = "Mozilla/5.0 (Windows NT 10.0) Chrome/131.0 Safari/537.36";
  // s1: an already-installed app (standalone) on the phone + a confirmed install on the laptop
  assert.equal((await call("POST", "/analytics/device", { token: tokens.s1, ua: android, body: { deviceId: "dev-s1-phone-0001", standalone: true, permission: "granted" } })).status, 204);
  await call("POST", "/analytics/device", { token: tokens.s1, ua: desktop, body: { deviceId: "dev-s1-laptop-001", installed: true, permission: "default" } });
  // s2: browser only, permission denied
  await call("POST", "/analytics/device", { token: tokens.s2, ua: desktop, body: { deviceId: "dev-s2-laptop-001", standalone: false, permission: "denied" } });
  // owner installs too, but must not count
  await call("POST", "/analytics/device", { token: tokens.owner, ua: android, body: { deviceId: "dev-owner-0000001", standalone: true } });
  // a repeat sync within a minute is ignored (throttled)
  await call("POST", "/analytics/device", { token: tokens.s1, ua: android, body: { deviceId: "dev-s1-phone-0001", standalone: true, permission: "granted" } });
  // junk device ids are ignored
  assert.equal((await call("POST", "/analytics/device", { token: tokens.s1, body: { deviceId: "../../x" } })).status, 204);
  assert.equal(await AnalyticsDevice.countDocuments({ userId: ids.s1 }), 2);
  await new Promise((ok) => setTimeout(ok, 200)); // activity rows are written in the background

  const a = (await call("GET", "/owner/analytics/adoption?range=today", { token: tokens.owner })).body;
  assert.equal(a.pwa.uniqueStudents, 1); // two devices, one student
  assert.equal(a.pwa.devices, 2);
  assert.equal(a.pwa.confirmedDevices, 1);
  assert.equal(a.pwa.inferredDevices, 1);
  assert.equal(a.pwa.confirmedStudents, 1);
  assert.equal(a.pwa.platforms.android, 1);
  assert.equal(a.pwa.platforms.desktop, 1);
  assert.equal(a.pwa.activeToday, 1);
  assert.equal(a.pwa.adoptionClassPct, 2);
  assert.equal(a.push.permission.granted, 1);
  assert.equal(a.push.permission.denied, 1);
  assert.equal(a.push.permission.default, 1);
  // the standalone launch made today an activity day for s1
  assert.ok(await Activity.findOne({ userId: ids.s1, pwa: true }));
});

test("push: existing rows count as active, expiry, unsubscribe vs logout, clicks deduped", async () => {
  const mkSub = (key, endpoint, extra = {}) =>
    PushSubscription.collection.insertOne({ userId: ids[key], endpoint, keys: { p256dh: "p", auth: "a" }, branch: "EEE", batch: 2024, isOwner: key === "owner", device: "Android · Chrome (app)", createdAt: new Date(Date.now() - 3 * 86400000), updatedAt: new Date(), ...extra });
  // rows shaped like the ones saved before analytics existed (no status field)
  await mkSub("s1", "https://push.example/s1-phone");
  await mkSub("s1", "https://push.example/s1-laptop");
  await mkSub("s2", "https://push.example/s2-gone");
  await mkSub("owner", "https://push.example/owner");

  const sent = [];
  webpush.sendNotification = async (sub) => {
    sent.push(sub.endpoint);
    if (sub.endpoint.endsWith("gone")) throw Object.assign(new Error("Gone"), { statusCode: 410 });
    if (sub.endpoint.endsWith("laptop")) throw Object.assign(new Error("boom"), { statusCode: 500 });
    return { statusCode: 201 };
  };
  const r = await pushTo({ branch: "EEE", batch: 2024 }, { title: "Test", body: "x", tag: "note-1" });
  assert.equal(r.sent, 2); // s1 phone + owner
  const gone = await PushSubscription.findOne({ endpoint: "https://push.example/s2-gone" }).lean();
  assert.equal(gone.status, "expired"); // kept for analytics, never sent again
  assert.equal(gone.keys, undefined);
  const d = await PushDispatch.findOne().lean();
  assert.deepEqual([d.attempted, d.accepted, d.failed, d.expired, d.audience], [3, 1, 1, 1, "mixed"]); // owner device not counted

  sent.length = 0;
  await pushTo({ branch: "EEE", batch: 2024 }, { title: "Again", body: "x" });
  assert.ok(!sent.includes("https://push.example/s2-gone"));

  // a tap, reported twice by the service worker, counts once
  for (let i = 0; i < 2; i++) assert.equal((await call("POST", "/push/click", { body: { d: String(d._id), e: "https://push.example/s1-phone" } })).status, 204);
  await call("POST", "/push/click", { body: { d: String(d._id), e: "https://push.example/owner" } }); // owner taps aren't counted
  assert.equal((await PushDispatch.findById(d._id).lean()).clicks, 1);

  // explicit turn-off vs. logout
  await call("POST", "/push/unsubscribe", { token: tokens.s1, body: { endpoint: "https://push.example/s1-laptop" } });
  assert.equal((await PushSubscription.findOne({ endpoint: "https://push.example/s1-laptop" }).lean()).status, "unsubscribed");
  await call("POST", "/push/unsubscribe", { token: tokens.s1, body: { endpoint: "https://push.example/s1-phone", reason: "logout" } });
  assert.equal((await PushSubscription.findOne({ endpoint: "https://push.example/s1-phone" }).lean()).status, "signed_out");
  // signing back in re-subscribes the same endpoint: active again, first subscription date kept
  await call("POST", "/push/subscribe", { token: tokens.s1, body: { subscription: { endpoint: "https://push.example/s1-phone", keys: { p256dh: "p", auth: "a" } }, device: "Android · Chrome (app)" } });
  const back = await PushSubscription.findOne({ endpoint: "https://push.example/s1-phone" }).lean();
  assert.equal(back.status, "active");
  assert.ok(back.lastVerifiedAt);

  const a = (await call("GET", "/owner/analytics/adoption?range=7d", { token: tokens.owner })).body;
  assert.equal(a.push.uniqueStudents, 1);
  assert.equal(a.push.devices, 1);
  assert.equal(a.push.ended.expired, 1);
  assert.equal(a.push.ended.unsubscribed, 1);
  assert.equal(a.push.delivery.notifications, 2);
  assert.equal(a.push.delivery.clicks, 1);
  assert.ok(a.push.delivery.ctrPct > 0);
  assert.equal(JSON.stringify(a).includes("push.example"), false); // endpoints never leave the server
  assert.equal(JSON.stringify(a).includes('"p256dh"'), false);
});

test("revoked permission marks the confirmed subscription revoked", async () => {
  await call("POST", "/analytics/device", { token: tokens.cr, body: { deviceId: "dev-cr-phone-00001", permission: "granted", subscribed: true, endpoint: "https://push.example/none" } });
  await PushSubscription.create({ userId: ids.cr, endpoint: "https://push.example/cr", keys: { p256dh: "p", auth: "a" }, branch: "EEE", batch: 2024 });
  await AnalyticsDevice.updateOne({ deviceId: "dev-cr-phone-00001" }, { $unset: { lastSyncAt: "" } });
  await call("POST", "/analytics/device", { token: tokens.cr, body: { deviceId: "dev-cr-phone-00001", permission: "granted", subscribed: true, endpoint: "https://push.example/cr" } });
  await AnalyticsDevice.updateOne({ deviceId: "dev-cr-phone-00001" }, { $unset: { lastSyncAt: "" } });
  await call("POST", "/analytics/device", { token: tokens.cr, body: { deviceId: "dev-cr-phone-00001", permission: "denied", subscribed: false } });
  assert.equal((await PushSubscription.findOne({ endpoint: "https://push.example/cr" }).lean()).status, "revoked");
});

test("activity: returning students and meaningful actions reach lifetime engagement", async () => {
  // s2 opens a material (a meaningful action) through the real tracking path
  const r = await call("GET", "/subjects", { token: tokens.s2 });
  assert.ok(r.status < 500);
  await new Promise((ok) => setTimeout(ok, 300));
  const e = await StudentEngagement.findOne({ userId: ids.s2 }).lean();
  assert.ok(e?.days?.length >= 1);
  // backfill twice: idempotent, no duplicate days
  await call("POST", "/owner/analytics/backfill", { token: tokens.owner });
  await call("POST", "/owner/analytics/backfill", { token: tokens.owner });
  const again = await StudentEngagement.findOne({ userId: ids.s2 }).lean();
  assert.equal(new Set(again.days).size, again.days.length);
  // the owner never gets an engagement row
  assert.equal(await StudentEngagement.countDocuments({ userId: ids.owner }), 0);
});

test("request metrics and client errors are recorded and sanitised", async () => {
  await call("POST", "/analytics/error", { body: { component: "frontend", message: "TypeError at https://preptrack.test/x?token=abc for a@b.co", page: "/resources?q=1" } });
  const h = (await call("GET", "/owner/analytics/health?range=today", { token: tokens.owner })).body;
  assert.ok(h.app.requests > 0);
  assert.ok(h.auth.unauthorized.value >= 1); // the 401s from the access test
  const fe = h.errors.recent.find((x) => x.component === "frontend");
  assert.ok(fe, "frontend error recorded");
  assert.ok(!fe.message.includes("a@b.co") && !fe.message.includes("token=abc"));
  assert.ok(await MetricBucket.countDocuments() > 0);
  assert.ok(h.monitoring.method.includes("not uptime monitoring"));
  // the API status ignores owner-only endpoints; the totals still include them
  assert.ok(h.studentFacing.requests < h.app.requests);
  assert.ok(h.slowest.every((e) => typeof e.route === "string"));
});

test("a CR can't reset the owner's password or change the owner's role", async () => {
  // the owner and the CR are in the same class here, as on the live site
  const before = (await User.findById(ids.owner).lean()).password;
  const reset = await call("PUT", `/users/${ids.owner}/reset-password`, { token: tokens.cr });
  assert.equal(reset.status, 400);
  assert.equal(reset.body.tempPassword, undefined);
  for (const role of ["admin", "student"]) assert.equal((await call("PUT", `/users/${ids.owner}/role`, { token: tokens.cr, body: { role } })).status, 400);
  const owner = await User.findById(ids.owner).lean();
  assert.equal(owner.password, before);
  assert.equal(owner.mustChangePassword, false);
  assert.equal(owner.role, "student");
  // classmates are still handled as before
  assert.equal((await call("PUT", `/users/${ids.s2}/reset-password`, { token: tokens.cr })).status, 200);
});
