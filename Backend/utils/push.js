import PushSubscription, { ACTIVE_SUB } from "../models/PushSubscription.js";
import PushDispatch from "../models/PushDispatch.js";
import { inClasses, openClasses } from "../config/community.js";

// Phone and laptop notifications (Web Push). Needs VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY;
// without them nothing is sent and the app hides the "Turn on notifications" button.
// Generate a pair once with: npx web-push generate-vapid-keys

const PUB = () => process.env.VAPID_PUBLIC_KEY || "";
const PRIV = () => process.env.VAPID_PRIVATE_KEY || "";
export const pushEnabled = () => !!(PUB() && PRIV());
export const publicKey = () => (pushEnabled() ? PUB() : null);

// the library is loaded by the first notification sent, not at start-up
let webpush = null;
async function setup() {
  if (webpush) return true;
  if (!pushEnabled()) return false;
  const { default: lib } = await import("web-push");
  lib.setVapidDetails(process.env.VAPID_SUBJECT || "https://preptrack-app.vercel.app", PUB(), PRIV());
  webpush = lib;
  return true;
}

const cut = (s, n) => {
  const t = String(s || "").replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

// What a notification is about, from its tag ("note-…", "forum-…", "owner-…"), for the analytics
export function kindOf(payload) {
  const tag = String(payload.tag || "");
  const title = String(payload.title || "");
  if (tag === "test") return "test";
  if (/^owner-/.test(tag)) return "announcement";
  if (/^note-/.test(tag)) return /^(New exam|Exam)/i.test(title) ? "exam" : "announcement";
  if (/^forum-/.test(tag)) return "forum";
  if (/repl/i.test(tag) || /repl/i.test(title)) return "reply";
  if (/digest|upload/i.test(tag) || /upload/i.test(title)) return "upload";
  if (/remind|exam/i.test(tag) || /exam/i.test(title)) return "reminder";
  return "other";
}

// Send one notification to every active device matching `filter`, leaving out `exceptUserId`.
// Never throws, and gives up after a few seconds so a slow push service can't hold up a request.
// payload: { title, body, url, tag, quiet } (quiet: replace an earlier one with the same tag without buzzing again)
// Each send is recorded as a PushDispatch: what the push services answered (accepted is not delivery).
export async function pushTo(filter, payload, { exceptUserId } = {}) {
  if (!(await setup())) return { sent: 0, skipped: "not configured" };
  try {
    const query = { ...filter, ...ACTIVE_SUB };
    if (exceptUserId) query.userId = { ...(query.userId || {}), $ne: exceptUserId };
    query["keys.p256dh"] = { $exists: true };
    const subs = await PushSubscription.find(query).lean();
    if (!subs.length) return { sent: 0 };
    const studentSubs = subs.filter((s) => !s.isOwner);
    // the dispatch id goes into the notification so the service worker can report a tap on it
    let dispatch = null;
    try {
      dispatch = await PushDispatch.create({
        kind: kindOf(payload),
        audience: studentSubs.length === subs.length ? "students" : studentSubs.length ? "mixed" : "owner",
        attempted: studentSubs.length,
        students: new Set(studentSubs.map((s) => String(s.userId))).size,
      });
    } catch {
      /* analytics only */
    }
    const body = JSON.stringify({
      title: cut(payload.title, 80),
      body: cut(payload.body, 180),
      url: payload.url || "/",
      tag: payload.tag || undefined,
      quiet: !!payload.quiet || undefined,
      d: dispatch ? String(dispatch._id) : undefined,
    });
    let sent = 0;
    const gone = [];
    const tallies = { accepted: 0, failed: 0, expired: 0, codes: {} };
    const failedSubs = [];
    const jobs = subs.map((s) =>
      webpush
        .sendNotification({ endpoint: s.endpoint, keys: s.keys }, body, { TTL: 24 * 3600, urgency: payload.urgent ? "high" : "normal" })
        .then(() => {
          sent++;
          if (!s.isOwner) tallies.accepted++;
        })
        .catch((err) => {
          // the device unsubscribed or the browser data was cleared: stop sending to it
          if (err?.statusCode === 404 || err?.statusCode === 410) {
            gone.push(s._id);
            if (!s.isOwner) tallies.expired++;
          } else {
            console.warn("Push error:", err?.statusCode || "", String(err?.body || err?.message || "").slice(0, 120));
            if (!s.isOwner) {
              tallies.failed++;
              const code = String(err?.statusCode || "network");
              tallies.codes[code] = (tallies.codes[code] || 0) + 1;
            }
            failedSubs.push({ id: s._id, code: err?.statusCode || 0 });
          }
        })
    );
    await Promise.race([Promise.allSettled(jobs), new Promise((r) => setTimeout(r, 8000))]);
    // Expired subscriptions are kept (without their keys) as "expired" for the analytics, never sent to again
    if (gone.length)
      await PushSubscription.updateMany({ _id: { $in: gone } }, { $set: { status: "expired", endedAt: new Date() }, $unset: { keys: "" } }).catch((err) =>
        console.warn("Couldn't mark expired subscriptions:", err.message)
      );
    if (failedSubs.length)
      await PushSubscription.bulkWrite(
        failedSubs.map((f) => ({ updateOne: { filter: { _id: f.id }, update: { $inc: { failures: 1 }, $set: { lastFailureAt: new Date(), lastFailureCode: f.code } } } })),
        { ordered: false }
      ).catch(() => {});
    if (dispatch) {
      const timedOut = Math.max(0, studentSubs.length - tallies.accepted - tallies.failed - tallies.expired);
      await PushDispatch.updateOne(
        { _id: dispatch._id },
        { $set: { accepted: tallies.accepted, failed: tallies.failed, expired: tallies.expired, timedOut, errorCodes: tallies.codes } }
      ).catch(() => {});
    }
    return { sent, removed: gone.length };
  } catch (err) {
    console.error("Push failed:", err.message);
    return { sent: 0, error: err.message };
  }
}

// Everyone in a class (branch + batch)
export const pushToClass = (cls, payload, opts) => pushTo({ branch: cls.branch, batch: cls.batch, isOwner: { $ne: true } }, payload, opts);

// One person, on all their devices
export const pushToUser = (userId, payload) => (userId ? pushTo({ userId }, payload) : Promise.resolve({ sent: 0 }));

// An announcement row (models/Notification.js) as a notification: the owner's go to every open class,
// a CR's (and exam posts) to that class. The person who posted it isn't notified.
export function pushAnnouncement(note, exceptUserId) {
  if (note.fromOwner) {
    return pushTo(
      { ...inClasses(openClasses()), isOwner: { $ne: true } },
      { title: `PrepTrack admin: ${note.title || "Announcement"}`, body: note.message, url: "/", tag: `owner-${note._id}`, urgent: true },
      { exceptUserId }
    );
  }
  const exam = /^(New exam|Rescheduled):/.test(note.message || "");
  return pushToClass(
    note,
    {
      title: exam ? (note.message.startsWith("Rescheduled") ? "Exam rescheduled" : "New exam posted") : note.priority ? "Important announcement" : `Announcement from ${note.createdBy || "your CR"}`,
      body: note.message,
      url: "/",
      tag: `note-${note._id}`,
      urgent: !!note.priority,
    },
    { exceptUserId }
  );
}
