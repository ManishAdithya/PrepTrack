// PYQ Lens × PrepTrack: the server-side launch state, owner-only release settings and the
// teaser's event counting, against a throwaway in-memory MongoDB.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { resolveState, cleanMediaUrl, videoOf } from "../utils/pyqLens.js";
import { LAUNCH_AT, DEFAULT_VIDEO_URL, EVENTS } from "../config/pyqLens.js";

// ---------- pure rules ----------

const before1 = new Date(LAUNCH_AT.getTime() - 1000);
const at = new Date(LAUNCH_AT.getTime());

test("launch instant is 25 Jan 2027 00:00 IST", () => {
  assert.equal(LAUNCH_AT.toISOString(), "2027-01-24T18:30:00.000Z");
  assert.equal(LAUNCH_AT.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }), "2027-01-25");
});

test("state: hint, then teaser once revealed, launching until released, live after both", () => {
  assert.equal(resolveState(null, before1), "hint"); // by default only the small hint
  assert.equal(resolveState({ teaserRevealed: true }, before1), "teaser");
  assert.equal(resolveState({ released: true }, before1), "hint"); // releasing early does not unlock it
  assert.equal(resolveState({ released: true, teaserRevealed: true }, before1), "teaser");
  assert.equal(resolveState({ teaserRevealed: true }, at), "launching");
  assert.equal(resolveState(null, at), "launching");
  assert.equal(resolveState({ released: false }, at), "launching");
  assert.equal(resolveState({ released: true }, at), "live");
  // switched off again after release: back to the availability state
  assert.equal(resolveState({ released: false, releasedAt: at }, new Date(at.getTime() + 86400000)), "launching");
  assert.equal(resolveState({ teaserVisible: false }, before1), "hidden");
  assert.equal(resolveState({ teaserVisible: false, released: true }, at), "live");
});

test("media addresses: https or a PrepTrack path only", () => {
  assert.equal(cleanMediaUrl(undefined), undefined);
  assert.equal(cleanMediaUrl(""), "");
  assert.equal(cleanMediaUrl("/pyq-lens/demo.mp4"), "/pyq-lens/demo.mp4");
  assert.equal(cleanMediaUrl("https://cdn.example.com/v.mp4"), "https://cdn.example.com/v.mp4");
  assert.equal(cleanMediaUrl("http://cdn.example.com/v.mp4"), null);
  assert.equal(cleanMediaUrl("javascript:alert(1)"), null);
  assert.equal(cleanMediaUrl("//evil.example/v.mp4"), null);
  assert.equal(cleanMediaUrl('https://x.example/"onerror=1'), null);
  assert.equal(cleanMediaUrl("https://x.example/" + "a".repeat(600)), null);
  assert.equal(videoOf(null).src, DEFAULT_VIDEO_URL);
  assert.equal(videoOf({ videoDisabled: true }).src, null);
});

// ---------- API ----------

let mongo, server, base, User, FeatureEvent, Material;
const tokens = {};
const ids = {};

const call = async (method, path, { token, body } = {}) => {
  const res = await fetch(base + path, {
    method,
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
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
  process.env.MONGO_URI = mongo.getUri("preptrack-pyqlens-test");
  process.env.JWT_SECRET = "test-secret-for-pyq-lens";
  process.env.VERCEL = "1"; // don't start the normal listener
  const { default: app } = await import("../server.js");
  ({ default: User } = await import("../models/User.js"));
  ({ default: FeatureEvent } = await import("../models/FeatureEvent.js"));
  ({ default: Material } = await import("../models/Material.js"));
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

test("status needs sign-in; students get the server's state and cannot preview", async () => {
  assert.equal((await call("GET", "/pyq-lens/status")).status, 401);
  const s = (await call("GET", "/pyq-lens/status?preview=live", { token: tokens.s1 })).body;
  const expected = Date.now() >= LAUNCH_AT.getTime() ? "launching" : "hint";
  assert.equal(s.state, expected);
  assert.equal(s.preview, false);
  assert.equal(s.launchAt, "2027-01-24T18:30:00.000Z");
  assert.ok(Math.abs(Date.parse(s.serverNow) - Date.now()) < 5000);
  assert.equal(s.video, null); // the demo video is kept back until launch
});

test("owner can preview every state", async () => {
  for (const st of ["hint", "teaser", "launching", "live"]) {
    const s = (await call("GET", `/pyq-lens/status?preview=${st}`, { token: tokens.owner })).body;
    assert.equal(s.state, st);
    assert.equal(s.preview, true);
  }
});

test("release settings are owner-only (404 for students and CRs)", async () => {
  for (const t of [tokens.s1, tokens.cr]) {
    assert.equal((await call("GET", "/owner/pyq-lens", { token: t })).status, 404);
    assert.equal((await call("PUT", "/owner/pyq-lens", { token: t, body: { released: true } })).status, 404);
  }
  assert.equal((await call("PUT", "/owner/pyq-lens", { body: { released: true } })).status, 401);
});

test("owner updates: validation, history, and students still can't get in before launch", async () => {
  assert.equal((await call("PUT", "/owner/pyq-lens", { token: tokens.owner, body: {} })).status, 400);
  assert.equal((await call("PUT", "/owner/pyq-lens", { token: tokens.owner, body: { released: "yes" } })).status, 400);
  assert.equal((await call("PUT", "/owner/pyq-lens", { token: tokens.owner, body: { videoUrl: "javascript:alert(1)" } })).status, 400);

  const r = await call("PUT", "/owner/pyq-lens", { token: tokens.owner, body: { released: true, videoUrl: "/pyq-lens/demo-720p.mp4" } });
  assert.equal(r.status, 200);
  assert.equal(r.body.config.released, true);
  assert.ok(r.body.config.releasedAt);
  assert.equal(r.body.video.src, "/pyq-lens/demo-720p.mp4");
  assert.deepEqual(r.body.history[0].changes.released, [false, true]);

  const s = (await call("GET", "/pyq-lens/status", { token: tokens.s2 })).body;
  assert.equal(s.state, Date.now() >= LAUNCH_AT.getTime() ? "live" : "hint");

  // revealing the full teaser is the owner's call too
  const rev = await call("PUT", "/owner/pyq-lens", { token: tokens.owner, body: { teaserRevealed: true } });
  assert.deepEqual(rev.body.history[0].changes.teaserRevealed, [false, true]);
  const s2 = (await call("GET", "/pyq-lens/status", { token: tokens.s2 })).body;
  assert.equal(s2.state, Date.now() >= LAUNCH_AT.getTime() ? "live" : "teaser");

  // hide the teaser, then put everything back
  await call("PUT", "/owner/pyq-lens", { token: tokens.owner, body: { teaserVisible: false } });
  const hidden = (await call("GET", "/pyq-lens/status", { token: tokens.s2 })).body;
  if (Date.now() < LAUNCH_AT.getTime()) {
    assert.equal(hidden.state, "hidden");
    assert.equal(hidden.video, null);
  }
  const back = await call("PUT", "/owner/pyq-lens", { token: tokens.owner, body: { released: false, teaserVisible: true, teaserRevealed: false, videoUrl: "" } });
  assert.equal(back.body.config.released, false);
  assert.equal(back.body.video.src, DEFAULT_VIDEO_URL);
});

test("events: whitelist, per-day cap, owner not counted, unique vs total", async () => {
  await FeatureEvent.deleteMany({});
  assert.equal((await call("POST", "/pyq-lens/events", { body: { event: "video_play" } })).status, 401);
  assert.equal((await call("POST", "/pyq-lens/events", { token: tokens.s1, body: { event: "countdown_tick" } })).status, 204);
  assert.equal((await call("POST", "/pyq-lens/events", { token: tokens.s1, body: { event: { $gt: "" } } })).status, 204);
  for (let i = 0; i < 3; i++) await call("POST", "/pyq-lens/events", { token: tokens.s1, body: { event: "video_play" } });
  await call("POST", "/pyq-lens/events", { token: tokens.s2, body: { event: "video_play" } });
  await call("POST", "/pyq-lens/events", { token: tokens.owner, body: { event: "video_play" } });
  // past the daily cap for impressions
  for (let i = 0; i < EVENTS.teaser_impression + 4; i++) await call("POST", "/pyq-lens/events", { token: tokens.s2, body: { event: "teaser_impression" } });
  await new Promise((r) => setTimeout(r, 150)); // events are written after the 204

  assert.equal(await FeatureEvent.countDocuments({ event: "countdown_tick" }), 0);
  assert.equal(await FeatureEvent.countDocuments({ userId: ids.owner }), 0);
  const o = (await call("GET", "/owner/pyq-lens", { token: tokens.owner })).body;
  const play = o.analytics.events.find((e) => e.event === "video_play");
  assert.equal(play.total, 4);
  assert.equal(play.unique, 2);
  const imp = o.analytics.events.find((e) => e.event === "teaser_impression");
  assert.equal(imp.total, EVENTS.teaser_impression);
  assert.equal(imp.unique, 1);
  assert.equal(o.analytics.reachedStudents, 2);
  assert.equal(o.analytics.trend.length, 30);
  assert.equal(o.analytics.trend.at(-1).viewers, 1);
});

test("contributions count real PYQ uploads, not owner or rejected ones", async () => {
  const mat = (uploaderId, extra = {}) =>
    Material.create({ title: "PYQ", branch: "EEE", batch: 2024, type: "pyq", uploadedBy: "x", uploaderId, releaseDate: new Date(), fileUrl: "https://x.test/a.pdf", ...extra });
  await mat(ids.s1);
  await mat(ids.s2, { status: "approved" });
  await mat(ids.s2, { status: "rejected" });
  await mat(ids.owner);
  await mat(ids.s1, { type: "note" });
  const o = (await call("GET", "/owner/pyq-lens", { token: tokens.owner })).body;
  assert.equal(o.contributions.allTime, 2);
  assert.equal(o.contributions.sinceTeaser, 2);
  assert.equal(o.contributions.contributorsSinceTeaser, 2);
  assert.deepEqual(o.contributions.byStatus, { pending: 1, approved: 1 });
});
