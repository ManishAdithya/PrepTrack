import Activity from "../models/Activity.js";
import { noteEngagement, isMeaningful } from "./analytics/engagement.js";
import { background } from "./background.js";

// Records what signed-in students do, one row per student per day (see models/Activity.js).
// Called from authMiddleware for every signed-in request; it writes after the response is sent,
// so it never slows a request down or breaks it.

export const dayKey = (d = new Date()) => new Date(d).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

// What a successful request means. Anything else that isn't a GET still counts as a visit.
const RULES = [
  ["POST", /^\/api\/upload\/?$/, "upload"],
  ["POST", /^\/api\/upload\/[^/]+\/open$/, "open"],
  ["POST", /^\/api\/upload\/[^/]+\/upvote$/, "helpful"],
  ["POST", /^\/api\/upload\/[^/]+\/report$/, "report"],
  ["POST", /^\/api\/discussions\/?$/, "post"],
  ["POST", /^\/api\/discussions\/[^/]+\/comment$/, "reply"],
  ["POST", /^\/api\/feedback\/?$/, "feedback"],
  // reading an announcement (tapping it / "Got it"); counted for retention's meaningful actions
  ["POST", /^\/api\/notification\/[^/]+\/(read|dismiss)$/, "read"],
  // CR work: reviewing uploads, exams, subjects, announcements, the class list
  ["PUT", /^\/api\/upload\/[^/]+\/status$/, "moderate"],
  ["DELETE", /^\/api\/upload\/[^/]+$/, "moderate"],
  ["*", /^\/api\/(exams|subjects)(\/[^/]+)?\/?$/, "moderate"],
  ["POST", /^\/api\/notification\/create$/, "moderate"],
  ["*", /^\/api\/users\/[^/]+(\/role|\/reset-password)?$/, "moderate"],
];

export function actionOf(method, path) {
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return "visit";
  // analytics sync calls are not student actions
  if (/^\/api\/(analytics|push)\//.test(path)) return "visit";
  const hit = RULES.find(([m, re]) => (m === "*" || m === method) && re.test(path));
  return hit ? hit[2] : "visit";
}

// A visit is written at most once every 10 minutes per student (per server instance);
// real actions are always written.
const lastVisit = new Map();
const VISIT_EVERY = 10 * 60 * 1000;

// Write one action to today's row, and the student's lifetime engagement when it's a new day
// or the first meaningful action of the day. `extra` sets more fields on the row (e.g. pwa: true).
export function recordActivity(userId, kind, extra = {}) {
  const now = new Date();
  const day = dayKey(now);
  const write = () =>
    Activity.updateOne(
      { userId, day },
      { $inc: { [`actions.${kind}`]: 1 }, $set: { lastAt: now, ...extra }, $setOnInsert: { firstAt: now } },
      { upsert: true }
    );
  return background(write()
    // two requests creating today's row at the same moment: the loser retries as an update
    .catch((err) => (err?.code === 11000 ? write() : Promise.reject(err)))
    .then((r) => noteEngagement(userId, { day, at: now, meaningful: isMeaningful(kind), newDay: !!r?.upsertedCount }))
    .catch((err) => console.warn("Activity tracking skipped:", err.message)));
}

export function trackActivity(req, res) {
  const user = req.user;
  if (!user || user.isOwner) return; // the owner runs the site and isn't a class member
  res.on("finish", () => {
    if (res.statusCode >= 400) return;
    const path = (req.originalUrl || "").split("?")[0];
    const kind = actionOf(req.method, path);
    const now = new Date();
    const day = dayKey(now);
    if (kind === "visit") {
      const key = `${user.id}|${day}`;
      if (now - (lastVisit.get(key) || 0) < VISIT_EVERY) return;
      lastVisit.set(key, +now);
      if (lastVisit.size > 5000) lastVisit.clear();
    }
    recordActivity(user.id, kind);
  });
}
