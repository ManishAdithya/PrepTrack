// Answers don't wait for notifications, the forum list stays small but shows the same cards,
// /auth/me reads the account once, and scheduled jobs don't count as student requests.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import webpush from "web-push";

let mongo, server, base, User, Discussion, Material, PushSubscription, MetricBucket;
const tokens = {};
const ids = {};
const call = async (method, path, who, body) => {
  const res = await fetch(base + path, { method, body: body && JSON.stringify(body), headers: { "content-type": "application/json", authorization: `Bearer ${tokens[who]}` } });
  return { status: res.status, body: await res.json().catch(() => null) };
};
const until = async (check) => {
  for (let i = 0; i < 100; i++) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 30));
  }
  assert.fail("timed out");
};

before(async () => {
  mongo = await MongoMemoryServer.create();
  const keys = webpush.generateVAPIDKeys();
  Object.assign(process.env, {
    MONGO_URI: mongo.getUri("speed"), JWT_SECRET: "speed-test-secret", VERCEL: "1", ALLOWED_ROLL_FORMATS: "AM.EN.U4EEE24###",
    VAPID_PUBLIC_KEY: keys.publicKey, VAPID_PRIVATE_KEY: keys.privateKey,
  });
  const { default: app } = await import("../server.js");
  ({ default: User } = await import("../models/User.js"));
  ({ default: Discussion } = await import("../models/Discussion.js"));
  ({ default: Material } = await import("../models/Material.js"));
  ({ default: PushSubscription } = await import("../models/PushSubscription.js"));
  ({ default: MetricBucket } = await import("../models/MetricBucket.js"));
  const db = await import("../config/db.js");
  await db.default();
  await db.ensureIndexes();
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}/api`;
  const mk = async (key, extra = {}) => {
    const u = await User.create({ name: key, displayName: `${key}-shown`, email: `${key}@x.test`, rollNumber: "AM.EN.U4EEE24001", branch: "EEE", batch: 2024, password: "secret-hash", ...extra });
    ids[key] = u._id;
    tokens[key] = jwt.sign({ id: u._id }, process.env.JWT_SECRET);
    await PushSubscription.create({ userId: u._id, endpoint: `https://push.example/${key}`, keys: { p256dh: "k", auth: "a" }, branch: "EEE", batch: 2024, isOwner: !!extra.isOwner });
  };
  await mk("a");
  await mk("b");
  await mk("cr", { role: "admin" });
  await mk("owner", { isOwner: true });
});
after(async () => {
  server?.close();
  await mongoose.disconnect();
  await mongo?.stop();
});

test("posting answers while the push service is still busy, and the notifications still go out", async () => {
  const waiting = [];
  webpush.sendNotification = (sub, body) => new Promise((done) => waiting.push({ to: sub.endpoint.split("/").pop(), ...JSON.parse(body), done }));
  const release = () => waiting.splice(0).forEach((w) => w.done());
  // each request must finish although no push is ever answered before it
  const expectPush = async (req, title, to) => {
    const r = await req;
    assert.ok(r.status < 300, `${title}: ${r.status}`);
    await until(() => to.every((t) => waiting.some((w) => w.to === t && title.test(w.title))));
    release();
    return r.body;
  };
  const q = await expectPush(call("POST", "/discussions", "a", { title: "Q1", body: "long details" }), /New question/, ["b", "cr", "owner"]);
  assert.equal(q.body, "long details"); // the new thread itself is answered in full
  await expectPush(call("POST", `/discussions/${q._id}/comment`, "b", { text: "hi" }), /New reply: Q1/, ["a"]);
  const exam = await expectPush(call("POST", "/exams", "cr", { subject: "Maths", type: "Quiz", date: "2030-01-01T10:00:00Z" }), /New exam/, ["a", "b"]);
  await expectPush(call("PUT", `/exams/${exam._id}`, "cr", { date: "2030-01-02T10:00:00Z" }), /rescheduled/, ["a", "b"]);
  await expectPush(call("POST", "/notification/create", "cr", { message: "Lab moved" }), /Announcement from/, ["a", "b"]);
  await expectPush(call("POST", "/owner/announcements", "owner", { title: "Hello", message: "All" }), /PrepTrack admin: Hello/, ["a", "b", "cr"]);
  const mat = (extra) => Material.create({ title: "Notes", branch: "EEE", batch: 2024, type: "note", uploadedBy: "a", uploaderId: ids.a, releaseDate: new Date(), fileUrl: "https://x.test/f", ...extra });
  const m1 = await mat();
  await expectPush(call("PUT", `/upload/${m1._id}/status`, "cr", { status: "approved" }), /upload is live/, ["a"]);
  const m2 = await mat({ upvotes: Array.from({ length: 50 }, () => new mongoose.Types.ObjectId()) });
  assert.equal((await expectPush(call("POST", `/upload/${m2._id}/upvote`, "b"), /upload is live/, ["a"])).communityApproved, true);
});

test("a notification that can't be sent never breaks the post or the server", async () => {
  const find = PushSubscription.find;
  const log = console.error;
  const logged = [];
  console.error = (...a) => logged.push(a.join(" "));
  PushSubscription.find = () => { throw new Error("push down"); };
  try {
    assert.equal((await call("POST", "/notification/create", "cr", { message: "x" })).status, 201);
    await until(() => logged.some((l) => /push down/.test(l)));
    const { runInBackground } = await import("../utils/background.js");
    runInBackground("Test", () => { throw new Error("sync"); });
    await until(() => logged.some((l) => /Test failed: sync/.test(l)));
  } finally {
    PushSubscription.find = find;
    console.error = log;
  }
  assert.equal((await call("GET", "/exams", "a")).status, 200);
});

test("forum list: everything a card shows, none of the reply texts, own class only", async () => {
  await Discussion.deleteMany({});
  const c = (author, extra = {}) => ({ author, authorId: ids.b, text: "a very long reply", ...extra });
  await Discussion.create([
    { title: "old", author: "a-shown", branch: "EEE", batch: 2024, createdAt: new Date(1000) },
    { title: "new", body: "details", author: "Real Name", byOwner: true, tags: ["pyqs"], branch: "EEE", batch: 2024, createdAt: new Date(2000), commentsCount: 5,
      comments: [c("gone", { removed: true }), c("x"), c("x"), c("Real Name", { byOwner: true }), c("y"), c("z")] },
    { title: "elsewhere", author: "q", branch: "EEE", batch: 2023 },
  ]);
  for (const who of ["a", "owner"]) {
    const { body } = await call("GET", "/discussions", who);
    assert.deepEqual(body.map((d) => d.title), ["new", "old"]);
    const [d] = body;
    assert.deepEqual([d.author, d.byOwner, d.tags, d.commentsCount, d.createdAt], ["Admin", true, ["pyqs"], 5, new Date(2000).toISOString()]);
    assert.deepEqual(d.comments, [{ author: "x" }, { author: "Admin" }, { author: "y" }]);
    assert.doesNotMatch(JSON.stringify(body), /long reply|details|Real Name/);
  }
  const full = (await call("GET", `/discussions/${(await Discussion.findOne({ title: "new" }))._id}`, "a")).body;
  assert.equal(full.comments.length, 6);
  assert.equal(full.body, "details");
  const plan = JSON.stringify(await Discussion.find({ branch: "EEE", batch: 2024 }).sort({ createdAt: -1 }).explain());
  assert.match(plan, /IXSCAN/);
  assert.doesNotMatch(plan, /COLLSCAN|"stage":"SORT"/);
});

test("/auth/me reads the account once and never sends private fields", async () => {
  let reads = 0;
  mongoose.set("debug", (coll, op) => { if (coll === "users" && op === "findOne") reads++; });
  let me;
  try {
    me = (await call("GET", "/auth/me", "a")).body;
  } finally {
    mongoose.set("debug", false);
  }
  assert.equal(reads, 1);
  const expected = await User.findById(ids.a).select("-password -failedLogins -lockedUntil");
  assert.deepEqual(me, JSON.parse(JSON.stringify(expected)));
  for (const k of ["password", "failedLogins", "lockedUntil"]) assert.ok(!(k in me), k);
  // an account from before batches existed still gets its batch in the same answer
  await User.collection.updateOne({ _id: ids.b }, { $unset: { batch: "" } });
  assert.equal((await call("GET", "/auth/me", "b")).body.batch, 2024);
  assert.equal((await User.findById(ids.b)).batch, 2024);
  await User.deleteOne({ _id: ids.b });
  assert.equal((await call("GET", "/auth/me", "b")).status, 401);
});

test("scheduled jobs count in the totals but not as student requests", async () => {
  const health = async () => (await call("GET", "/owner/analytics/health?range=today", "owner")).body;
  const before = await health();
  const hour = new Date();
  hour.setUTCMinutes(0, 0, 0);
  const hist = new Array(15).fill(0);
  hist[12] = 40;
  await MetricBucket.create({ hour, route: "GET /api/cron/daily", count: 40, s2xx: 40, totalMs: 160000, maxMs: 4500, hist, warmHist: hist });
  const now = await health();
  assert.ok(now.app.requests >= before.app.requests + 40);
  assert.ok(now.studentFacing.requests < before.studentFacing.requests + 40);
  assert.ok(now.studentFacing.p95 < 3000);
});
