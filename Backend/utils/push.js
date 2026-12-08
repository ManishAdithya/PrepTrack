import webpush from "web-push";
import PushSubscription from "../models/PushSubscription.js";
import { inClasses, openClasses } from "../config/community.js";

// Phone and laptop notifications (Web Push). Needs VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY;
// without them nothing is sent and the app hides the "Turn on notifications" button.
// Generate a pair once with: npx web-push generate-vapid-keys

const PUB = () => process.env.VAPID_PUBLIC_KEY || "";
const PRIV = () => process.env.VAPID_PRIVATE_KEY || "";
export const pushEnabled = () => !!(PUB() && PRIV());
export const publicKey = () => (pushEnabled() ? PUB() : null);

let ready = false;
function setup() {
  if (ready || !pushEnabled()) return ready;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "https://preptrack-app.vercel.app", PUB(), PRIV());
  return (ready = true);
}

const cut = (s, n) => {
  const t = String(s || "").replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

// Send one notification to every device matching `filter`, leaving out `exceptUserId`.
// Never throws, and gives up after a few seconds so a slow push service can't hold up a request.
// payload: { title, body, url, tag, quiet } (quiet: replace an earlier one with the same tag without buzzing again)
export async function pushTo(filter, payload, { exceptUserId } = {}) {
  if (!setup()) return { sent: 0, skipped: "not configured" };
  try {
    const query = { ...filter };
    if (exceptUserId) query.userId = { ...(query.userId || {}), $ne: exceptUserId };
    const subs = await PushSubscription.find(query).lean();
    if (!subs.length) return { sent: 0 };
    const body = JSON.stringify({
      title: cut(payload.title, 80),
      body: cut(payload.body, 180),
      url: payload.url || "/",
      tag: payload.tag || undefined,
      quiet: !!payload.quiet || undefined,
    });
    let sent = 0;
    const gone = [];
    const jobs = subs.map((s) =>
      webpush
        .sendNotification({ endpoint: s.endpoint, keys: s.keys }, body, { TTL: 24 * 3600, urgency: payload.urgent ? "high" : "normal" })
        .then(() => sent++)
        .catch((err) => {
          // the device unsubscribed or the browser data was cleared: forget it
          if (err?.statusCode === 404 || err?.statusCode === 410) gone.push(s._id);
          else console.error("Push error:", err?.statusCode || "", err?.body || err?.message);
        })
    );
    await Promise.race([Promise.allSettled(jobs), new Promise((r) => setTimeout(r, 8000))]);
    if (gone.length) await PushSubscription.deleteMany({ _id: { $in: gone } });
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
