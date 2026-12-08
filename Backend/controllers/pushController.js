import PushSubscription from "../models/PushSubscription.js";
import { publicKey, pushEnabled, pushToUser } from "../utils/push.js";

// GET /api/push/key — the public key browsers need to subscribe (null when notifications aren't set up)
export const getPushKey = (req, res) => res.json({ key: publicKey() });

// POST /api/push/subscribe — this device wants notifications for the signed-in person
export const subscribe = async (req, res) => {
  try {
    if (!pushEnabled()) return res.status(503).json({ message: "Notifications aren't set up on the server yet." });
    const { endpoint, keys } = req.body?.subscription || {};
    if (!endpoint || !/^https:\/\//.test(endpoint) || !keys?.p256dh || !keys?.auth) {
      return res.status(400).json({ message: "That isn't a valid notification subscription." });
    }
    const now = new Date();
    await PushSubscription.findOneAndUpdate(
      { endpoint },
      {
        $set: {
          userId: req.user.id,
          endpoint,
          keys: { p256dh: keys.p256dh, auth: keys.auth },
          branch: req.user.branch,
          batch: req.user.batch,
          isOwner: !!req.user.isOwner,
          device: String(req.body.device || "").slice(0, 60),
          status: "active",
          lastVerifiedAt: now,
          ...(req.body.deviceId ? { deviceId: String(req.body.deviceId).slice(0, 64) } : {}),
        },
        $unset: { endedAt: "" },
        $setOnInsert: { firstSubscribedAt: now },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    res.status(201).json({ ok: true });
  } catch (err) {
    console.error("Push Subscribe Error:", err);
    res.status(500).json({ message: "Couldn't turn on notifications" });
  }
};

// POST /api/push/unsubscribe — this device stops getting notifications (also called on log out)
export const unsubscribe = async (req, res) => {
  try {
    const endpoint = req.body?.endpoint;
    if (endpoint)
      await PushSubscription.updateOne(
        { endpoint, userId: req.user.id },
        { $set: { status: req.body?.reason === "logout" ? "signed_out" : "unsubscribed", endedAt: new Date() }, $unset: { keys: "" } }
      );
    res.json({ ok: true });
  } catch (err) {
    console.error("Push Unsubscribe Error:", err);
    res.status(500).json({ message: "Couldn't turn off notifications" });
  }
};

// POST /api/push/test — a test notification to the signed-in person's devices
export const sendTest = async (req, res) => {
  const result = await pushToUser(req.user.id, {
    title: "Notifications are on",
    body: "You'll hear about new exams, announcements and replies to your questions here.",
    url: req.user.isOwner ? "/owner" : "/",
    tag: "test",
  });
  res.json(result);
};
