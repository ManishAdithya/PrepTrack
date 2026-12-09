import FeatureFlag from "../models/FeatureFlag.js";
import FeatureEvent from "../models/FeatureEvent.js";
import Material from "../models/Material.js";
import User from "../models/User.js";
import { FEATURE_KEY, LAUNCH_AT, EVENTS, DEFAULT_VIDEO_URL, DEFAULT_POSTER_URL } from "../config/pyqLens.js";
import { resolveState, videoOf, cleanMediaUrl, STATES } from "../utils/pyqLens.js";
import { istDay, addDays, dayList } from "../utils/analytics/time.js";

// ---------- the flag, cached briefly per server instance ----------
const CACHE_MS = 30 * 1000;
let cache = { at: 0, flag: null };

async function loadFlag({ fresh = false } = {}) {
  if (!fresh && cache.at && Date.now() - cache.at < CACHE_MS) return cache.flag;
  const flag = await FeatureFlag.findOne({ key: FEATURE_KEY }).lean();
  cache = { at: Date.now(), flag };
  return flag;
}
export const clearFlagCache = () => {
  cache = { at: 0, flag: null };
};

// ---------- student side ----------

// GET /api/pyq-lens/status — what the dashboard card shows. The owner may add ?preview=teaser|launching|live
// to see a state before it is real; for everyone else the parameter is ignored.
export const getStatus = async (req, res) => {
  try {
    const flag = await loadFlag();
    const now = new Date();
    let state = resolveState(flag, now);
    const preview = req.user.isOwner && STATES.includes(req.query.preview) && req.query.preview !== "hidden" ? req.query.preview : null;
    if (preview) state = preview;
    res.set("Cache-Control", "no-store");
    res.json({
      state,
      preview: !!preview,
      launchAt: LAUNCH_AT.toISOString(),
      serverNow: now.toISOString(),
      // the demo video is kept back until launch (the hint and teaser don't show it)
      video: state === "live" ? videoOf(flag) : null,
    });
  } catch (err) {
    console.error("pyq-lens status:", err.message);
    res.status(500).json({ message: "Couldn't load PYQ Lens" });
  }
};

// a quick per-instance brake on bursts (the database cap below is the real limit)
const BURST = { windowMs: 60 * 1000, max: 30 };
const recent = new Map();
function tooMany(userId) {
  const now = Date.now();
  const r = recent.get(userId);
  if (!r || now - r.start > BURST.windowMs) {
    recent.set(userId, { start: now, n: 1 });
    if (recent.size > 5000) for (const [k, v] of recent) if (now - v.start > BURST.windowMs) recent.delete(k);
    return false;
  }
  r.n += 1;
  return r.n > BURST.max;
}

// POST /api/pyq-lens/events { event } — one genuine interaction. Always answers 204.
// Each person adds at most EVENTS[event] of one kind per India-time day; owner accounts are not counted.
export const recordEvent = async (req, res) => {
  res.status(204).end();
  try {
    const event = String(req.body?.event || "");
    const cap = EVENTS[event];
    if (!cap || req.user.isOwner || tooMany(String(req.user.id))) return;
    const now = new Date();
    const key = { feature: FEATURE_KEY, event, userId: req.user.id, day: istDay(now) };
    await FeatureEvent.updateOne(
      { ...key, count: { $lt: cap } },
      {
        $inc: { count: 1 },
        $set: { lastAt: now, role: req.user.role, branch: req.user.branch, batch: req.user.batch },
        $setOnInsert: { firstAt: now },
      },
      { upsert: true }
    );
  } catch (err) {
    // E11000: the day's row exists and is already at its cap
    if (err?.code !== 11000) console.error("pyq-lens event:", err.message);
  }
};

// ---------- owner side ----------

const configOf = (flag) => ({
  released: !!flag?.released,
  teaserVisible: flag ? flag.teaserVisible !== false : true,
  teaserRevealed: !!flag?.teaserRevealed,
  videoUrl: flag?.videoUrl || "",
  posterUrl: flag?.posterUrl || "",
  videoDisabled: !!flag?.videoDisabled,
  releasedAt: flag?.releasedAt || null,
  updatedAt: flag?.updatedAt || null,
  updatedBy: flag?.updatedBy || "",
});

export async function teaserAnalytics(now) {
  const today = istDay(now);
  const from30 = addDays(today, -29);
  const [byEvent, anyUnique, daily, firstRow] = await Promise.all([
    FeatureEvent.aggregate([
      { $match: { feature: FEATURE_KEY } },
      {
        $group: {
          _id: "$event",
          total: { $sum: "$count" },
          users: { $addToSet: "$userId" },
          today: { $sum: { $cond: [{ $eq: ["$day", today] }, "$count", 0] } },
        },
      },
      { $project: { total: 1, today: 1, unique: { $size: "$users" } } },
    ]),
    FeatureEvent.distinct("userId", { feature: FEATURE_KEY }),
    FeatureEvent.aggregate([
      { $match: { feature: FEATURE_KEY, day: { $gte: from30 } } },
      { $group: { _id: { day: "$day", event: "$event" }, total: { $sum: "$count" }, unique: { $sum: 1 } } },
    ]),
    FeatureEvent.findOne({ feature: FEATURE_KEY }).sort({ day: 1 }).select("day").lean(),
  ]);

  const events = Object.keys(EVENTS).map((e) => {
    const row = byEvent.find((r) => r._id === e);
    return { event: e, total: row?.total || 0, unique: row?.unique || 0, today: row?.today || 0 };
  });
  const perDay = new Map();
  for (const r of daily) perDay.set(`${r._id.day}|${r._id.event}`, r);
  const trend = dayList(from30, today).map((day) => {
    const get = (e) => perDay.get(`${day}|${e}`) || { total: 0, unique: 0 };
    return {
      day,
      hintViewers: get("hint_impression").unique,
      viewers: get("teaser_impression").unique,
      impressions: get("teaser_impression").total,
      plays: get("video_play").total,
      contributeClicks: get("contribute_click").total,
    };
  });
  return { events, reachedStudents: anyUnique.length, firstDay: firstRow?.day || null, trend };
}

// Real PYQ uploads (the existing Resources flow), not counting owner accounts or rejected uploads
export async function contributions(sinceDay) {
  const owners = await User.find({ isOwner: true }).select("_id").lean();
  const base = { type: "pyq", status: { $ne: "rejected" }, uploaderId: { $nin: owners.map((o) => o._id) } };
  const since = sinceDay ? new Date(Date.parse(`${sinceDay}T00:00:00Z`) - 330 * 60000) : null;
  const [allTime, byStatus, sinceRows] = await Promise.all([
    Material.countDocuments(base),
    Material.aggregate([{ $match: base }, { $group: { _id: "$status", n: { $sum: 1 } } }]),
    since ? Material.find({ ...base, createdAt: { $gte: since } }).select("uploaderId").lean() : [],
  ]);
  return {
    allTime,
    byStatus: Object.fromEntries(byStatus.map((r) => [r._id, r.n])),
    sinceTeaser: since ? sinceRows.length : null,
    contributorsSinceTeaser: since ? new Set(sinceRows.map((r) => String(r.uploaderId))).size : null,
  };
}

// GET /api/owner/pyq-lens — release settings, what students see right now, and the teaser's numbers
export const getOwnerPyqLens = async (req, res) => {
  try {
    const now = new Date();
    const flag = await loadFlag({ fresh: true });
    const analytics = await teaserAnalytics(now);
    res.json({
      generatedAt: now.toISOString(),
      launchAt: LAUNCH_AT.toISOString(),
      serverNow: now.toISOString(),
      studentState: resolveState(flag, now),
      config: configOf(flag),
      defaults: { videoUrl: DEFAULT_VIDEO_URL, posterUrl: DEFAULT_POSTER_URL },
      video: videoOf(flag),
      analytics,
      contributions: await contributions(analytics.firstDay),
      history: (flag?.history || []).slice(-10).reverse(),
    });
  } catch (err) {
    console.error("owner pyq-lens:", err.message);
    res.status(500).json({ message: "Couldn't load PYQ Lens settings" });
  }
};

// PUT /api/owner/pyq-lens { released?, teaserVisible?, videoUrl?, posterUrl?, videoDisabled? }
export const updateOwnerPyqLens = async (req, res) => {
  try {
    const b = req.body || {};
    const set = {};
    for (const k of ["released", "teaserVisible", "teaserRevealed", "videoDisabled"]) {
      if (b[k] === undefined) continue;
      if (typeof b[k] !== "boolean") return res.status(400).json({ message: `${k} must be true or false` });
      set[k] = b[k];
    }
    for (const k of ["videoUrl", "posterUrl"]) {
      const v = cleanMediaUrl(b[k]);
      if (v === undefined) continue;
      if (v === null) return res.status(400).json({ message: `${k === "videoUrl" ? "Video" : "Poster"} must be an https:// address or a path on PrepTrack` });
      set[k] = v;
    }
    if (!Object.keys(set).length) return res.status(400).json({ message: "Nothing to change" });

    const before = (await FeatureFlag.findOne({ key: FEATURE_KEY }).lean()) || {};
    const changes = {};
    for (const [k, v] of Object.entries(set)) {
      const old = before[k] ?? (k === "teaserVisible" ? true : k.endsWith("Url") ? "" : false);
      if (old !== v) changes[k] = [old, v];
    }
    if (set.released === true && !before.released) set.releasedAt = new Date();
    const who = req.user.name || "owner";
    const update = { $set: { ...set, updatedBy: who } };
    if (Object.keys(changes).length) update.$push = { history: { $each: [{ at: new Date(), by: who, changes }], $slice: -30 } };
    await FeatureFlag.updateOne({ key: FEATURE_KEY }, update, { upsert: true });
    clearFlagCache();
    return getOwnerPyqLens(req, res);
  } catch (err) {
    console.error("owner pyq-lens update:", err.message);
    res.status(500).json({ message: "Couldn't save PYQ Lens settings" });
  }
};
