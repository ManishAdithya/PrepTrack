// The performance work must not change who sees what: private answers are never marked cacheable,
// requests that share an account lookup never mix up students, and role changes apply at once.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";

let mongo, server, base, User, Leaderboard, Notification, MetricBucket, ensureIndexes, flushMetrics;
const tokens = {};
const ids = {};
const get = async (path, who, method = "GET", body) => {
  const res = await fetch(base + path, { method, body: body && JSON.stringify(body), headers: { "content-type": "application/json", ...(who ? { authorization: `Bearer ${tokens[who]}` } : {}) } });
  return { status: res.status, headers: res.headers, body: await res.json().catch(() => null) };
};

before(async () => {
  mongo = await MongoMemoryServer.create();
  Object.assign(process.env, { MONGO_URI: mongo.getUri("perf"), JWT_SECRET: "perf-test-secret", VERCEL: "1", ALLOWED_ROLL_FORMATS: "AM.EN.U4EEE24###" });
  const { default: app } = await import("../server.js");
  ({ default: User } = await import("../models/User.js"));
  ({ default: Leaderboard } = await import("../models/Leaderboard.js"));
  ({ default: Notification } = await import("../models/Notification.js"));
  ({ default: MetricBucket } = await import("../models/MetricBucket.js"));
  ({ flushMetrics } = await import("../utils/analytics/metrics.js"));
  const db = await import("../config/db.js");
  ensureIndexes = db.ensureIndexes;
  await db.default();
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}/api`;
  const mk = async (key, extra = {}) => {
    const u = await User.create({ name: key, displayName: `${key}-shown`, email: `${key}@x.test`, rollNumber: "AM.EN.U4EEE24001", branch: "EEE", batch: 2024, ...extra });
    ids[key] = u._id;
    tokens[key] = jwt.sign({ id: u._id }, process.env.JWT_SECRET, { expiresIn: "7d" });
  };
  await mk("a");
  await mk("b", { hideFromLeaderboard: true });
  await mk("cr", { role: "admin" });
  await mk("other", { batch: 2023 });
  tokens.expired = jwt.sign({ id: ids.a }, process.env.JWT_SECRET, { expiresIn: -10 });
  await Leaderboard.create([{ studentId: ids.a, score: 10, contributions: 1 }, { studentId: ids.b, score: 30, contributions: 2 }, { studentId: ids.cr, score: 10 }, { studentId: ids.other, score: 99 }]);
});
after(async () => {
  server?.close();
  await mongoose.disconnect();
  await mongo?.stop();
});

test("production connects without building indexes; ensureIndexes builds them all", async () => {
  assert.equal(mongoose.connection.config.autoIndex, false);
  assert.equal((await User.collection.indexes()).length, 1); // only _id
  const r = await ensureIndexes();
  assert.deepEqual(r.failed, []);
  assert.ok((await Leaderboard.collection.indexes()).some((i) => i.key.studentId));
  assert.ok((await User.collection.indexes()).some((i) => i.key.email && i.unique));
  assert.deepEqual((await ensureIndexes()).failed, []); // safe to repeat
});

test("private answers can't be stored by a shared cache; public settings can", async () => {
  for (const p of ["/auth/me", "/leaderboard", "/upload", "/notification", "/subjects", "/exams"]) {
    const r = await get(p, "a");
    assert.equal(r.status, 200, p);
    assert.equal(r.headers.get("cache-control"), "private, no-cache", p);
    assert.match(r.headers.get("vary"), /Authorization/, p);
  }
  for (const p of ["/auth/rules", "/push/key"]) {
    const r = await get(p);
    assert.equal(r.status, 200, p);
    assert.match(r.headers.get("cache-control"), /s-maxage/, p);
  }
  assert.deepEqual((await get("/health")).body, { ok: true });
});

test("missing, bad and expired tokens are still refused", async () => {
  tokens.bad = "nonsense";
  for (const who of [undefined, "bad", "expired"]) {
    const r = await get("/leaderboard", who);
    assert.equal(r.status, 401);
    assert.doesNotMatch(r.headers.get("cache-control"), /public|s-maxage/);
  }
});

test("parallel requests by different students never share an identity", async () => {
  const who = Array.from({ length: 60 }, (_, i) => ["a", "b", "cr", "other"][i % 4]);
  const out = await Promise.all(who.map((w) => get("/auth/me", w)));
  out.forEach((r, i) => assert.equal(r.body._id, String(ids[who[i]])));
});

test("removing a CR's role applies to the very next request", async () => {
  assert.equal((await get("/upload/all", "cr")).status, 200);
  await User.updateOne({ _id: ids.cr }, { role: "student" });
  assert.equal((await get("/upload/all", "cr")).status, 403);
  await User.deleteOne({ _id: ids.other });
  assert.equal((await get("/auth/me", "other")).status, 401);
});

test("leaderboard: own class only, ordered, hidden names stay hidden, no ids", async () => {
  const { body } = await get("/leaderboard", "a");
  assert.deepEqual(body, [
    { name: "Hidden classmate", hidden: true, isMe: false, branch: "EEE", contributions: 2, score: 30, rank: 1 },
    { name: "a-shown", hidden: false, isMe: true, branch: "EEE", contributions: 1, score: 10, rank: 2 },
    { name: "cr-shown", hidden: false, isMe: false, branch: "EEE", contributions: 0, score: 10, rank: 3 },
  ]);
  assert.equal((await get("/leaderboard", "b")).body[0].name, "b-shown");
});

test("a change shows in the next read", async () => {
  const n = await Notification.create({ message: "hi", branch: "EEE", batch: 2024 });
  assert.equal((await get("/notification", "a")).body[0].read, false);
  await get(`/notification/${n._id}/read`, "a", "POST");
  assert.equal((await get("/notification", "a")).body[0].read, true);
  assert.equal((await get("/notification", "b")).body[0].read, false);
});

test("timing: header on every answer, cold and warm counted apart", async () => {
  const r = await get("/exams", "a");
  assert.match(r.headers.get("server-timing"), /db;dur=[\d.]+, auth;dur=[\d.]+, app;dur=[\d.]+, total;dur=/);
  await new Promise((r2) => setTimeout(r2, 50));
  await flushMetrics({ force: true });
  const row = await MetricBucket.findOne({ route: "GET /api/exams" }).lean();
  const warm = Object.values(row.warmHist).reduce((t, n) => t + (n || 0), 0);
  assert.equal(row.cold + warm, row.count);
});
