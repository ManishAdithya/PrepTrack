import mongoose from "mongoose";
import AnalyticsDevice from "../models/AnalyticsDevice.js";
import AnalyticsMeta from "../models/AnalyticsMeta.js";
import PushSubscription from "../models/PushSubscription.js";
import PushDispatch from "../models/PushDispatch.js";
import PushClick from "../models/PushClick.js";
import { platformOf, browserOf, normPermission } from "../utils/analytics/device.js";
import { recordError } from "../utils/analytics/errors.js";
import { recordActivity } from "../utils/activity.js";

// Endpoints the app calls in the background for the owner analytics. Each one answers quickly and
// never returns an error the app has to deal with: analytics must not get in a student's way.

const validDeviceId = (id) => typeof id === "string" && /^[A-Za-z0-9-]{8,64}$/.test(id);
const SYNC_MIN_MS = 60 * 1000; // a device can't write more than once a minute

// POST /api/analytics/device — this browser's install and notification state, for the signed-in person.
// body: { deviceId, standalone, installed (appinstalled fired), permission, subscribed, endpoint, swRegistered, iosHint }
export const syncDevice = async (req, res) => {
  try {
    const b = req.body || {};
    if (!validDeviceId(b.deviceId)) return res.status(204).end();
    const now = new Date();
    const userId = req.user.id;
    const existing = await AnalyticsDevice.findOne({ userId, deviceId: b.deviceId }, { lastSyncAt: 1, install: 1 }).lean();
    if (existing?.lastSyncAt && now - existing.lastSyncAt < SYNC_MIN_MS && !b.installed) return res.status(204).end();

    const ua = req.get("user-agent") || "";
    const set = {
      branch: req.user.branch,
      batch: req.user.batch,
      role: req.user.role,
      isOwner: !!req.user.isOwner,
      platform: platformOf(ua, b.iosHint ? "ios" : ""),
      browser: browserOf(ua),
      lastSeenAt: now,
      lastSyncAt: now,
      "push.permission": normPermission(b.permission),
      "push.subscribed": !!b.subscribed,
      "push.checkedAt": now,
    };
    if (typeof b.swRegistered === "boolean") set.swRegistered = b.swRegistered;
    const min = {};
    if (b.standalone) {
      set["install.lastStandaloneAt"] = now;
      min["install.firstStandaloneAt"] = now;
      min["install.firstDetectedAt"] = now;
    }
    if (b.installed) {
      min["install.confirmedAt"] = now;
      min["install.firstDetectedAt"] = now;
      set["install.source"] = "appinstalled";
    } else if (b.standalone && !existing?.install?.source) {
      set["install.source"] = "standalone";
    }

    // the subscription this browser holds right now: confirm it (never create one here)
    let sub = null;
    if (b.subscribed && typeof b.endpoint === "string" && /^https:\/\//.test(b.endpoint)) {
      sub = await PushSubscription.findOne({ endpoint: b.endpoint, userId }, { _id: 1, status: 1, device: 1, createdAt: 1 }).lean();
      if (sub) {
        set["push.subscriptionId"] = sub._id;
        await PushSubscription.updateOne({ _id: sub._id }, { $set: { lastVerifiedAt: now, deviceId: b.deviceId } });
        // a device recovered from an old "(app)" subscription label is this same device: merge it
        const legacyId = `legacy-sub-${sub._id}`;
        const legacy = await AnalyticsDevice.findOneAndDelete({ userId, deviceId: legacyId }).lean();
        if (legacy) {
          await AnalyticsMeta.updateOne({ key: "legacy-merged" }, { $addToSet: { value: legacyId } }, { upsert: true });
          if (legacy.install?.firstStandaloneAt) {
            min["install.firstStandaloneAt"] = legacy.install.firstStandaloneAt;
            min["install.firstDetectedAt"] = legacy.install.firstStandaloneAt;
          }
        }
      }
    }
    // Permission blocked in the browser: the subscription that device last confirmed can't show anything
    if (b.permission === "denied") {
      const prev = await AnalyticsDevice.findOne({ userId, deviceId: b.deviceId }, { "push.subscriptionId": 1 }).lean();
      if (prev?.push?.subscriptionId)
        await PushSubscription.updateOne(
          { _id: prev.push.subscriptionId, status: { $nin: ["unsubscribed", "signed_out", "expired", "revoked"] } },
          { $set: { status: "revoked", endedAt: now }, $unset: { keys: "" } }
        );
    }

    const update = { $set: set, $setOnInsert: { firstSeenAt: now } };
    if (Object.keys(min).length) update.$min = min;
    await AnalyticsDevice.updateOne({ userId, deviceId: b.deviceId }, update, { upsert: true });

    // a standalone launch marks today's activity row as used "in the app" (owner excluded)
    if (b.standalone && !req.user.isOwner) recordActivity(userId, "visit", { pwa: true });
    res.status(204).end();
  } catch (err) {
    if (err?.code !== 11000) console.warn("Device sync skipped:", err.message);
    res.status(204).end();
  }
};

// POST /api/analytics/error — a browser-side error (sanitised again on the server). No sign-in needed,
// because errors can happen before it. Throttled per IP.
const perIp = new Map();
export const reportClientError = (req, res) => {
  try {
    const key = req.ip || "unknown";
    const now = Date.now();
    const rec = perIp.get(key) || { at: now, n: 0 };
    if (now - rec.at > 3600000) {
      rec.at = now;
      rec.n = 0;
    }
    rec.n++;
    perIp.set(key, rec);
    if (perIp.size > 5000) perIp.clear();
    if (rec.n <= 30) {
      const b = req.body || {};
      const component = ["frontend", "sw", "push"].includes(b.component) ? b.component : "frontend";
      recordError({ component, severity: b.severity === "warning" ? "warning" : "error", message: String(b.message || "").slice(0, 500), route: String(b.page || "").split("?")[0].slice(0, 80) });
    }
  } catch {
    /* ignore */
  }
  res.status(204).end();
};

// POST /api/push/click — the service worker reports a tap on a notification: { d: dispatchId, e: endpoint }.
// No sign-in (the service worker has no token). Counted once per notification per device.
export const recordClick = async (req, res) => {
  try {
    const { d, e } = req.body || {};
    if (!mongoose.isValidObjectId(d) || typeof e !== "string" || !/^https:\/\//.test(e)) return res.status(204).end();
    const [dispatch, sub] = await Promise.all([PushDispatch.findById(d, { _id: 1 }).lean(), PushSubscription.findOne({ endpoint: e }, { _id: 1, userId: 1, isOwner: 1 }).lean()]);
    if (!dispatch || !sub || sub.isOwner) return res.status(204).end();
    const r = await PushClick.updateOne({ dispatchId: d, subscriptionId: sub._id }, { $setOnInsert: { userId: sub.userId, at: new Date() } }, { upsert: true });
    if (r.upsertedCount) await PushDispatch.updateOne({ _id: d }, { $inc: { clicks: 1 } });
  } catch (err) {
    if (err?.code !== 11000) console.warn("Click tracking skipped:", err.message);
  }
  res.status(204).end();
};
