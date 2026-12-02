import Material from "../models/Material.js";
import { pushToClass } from "./push.js";

// One evening notification per class about what went live that day, instead of one per upload:
// "3 new uploads today" / "Power Electronics, Control Systems and 1 more". Run by the daily job
// (routes/cronRoutes.js). Each upload is counted once; uploads approved long ago are never re-announced.

const WINDOW = 36 * 3600 * 1000; // catches anything approved since the last run, even if a run is late

const list = (names) => {
  if (names.length <= 2) return names.join(" and ");
  return `${names.slice(0, 2).join(", ")} and ${names.length - 2} more`;
};

export async function sendUploadDigest(now = new Date()) {
  const fresh = await Material.find(
    { status: "approved", digestedAt: null, updatedAt: { $gte: new Date(now - WINDOW) } },
    { branch: 1, batch: 1, subject: 1, title: 1 }
  ).lean();
  const byClass = new Map();
  for (const m of fresh) {
    if (!m.branch || !m.batch) continue;
    const k = `${m.branch}|${m.batch}`;
    if (!byClass.has(k)) byClass.set(k, []);
    byClass.get(k).push(m);
  }
  const out = [];
  for (const [k, items] of byClass) {
    const [branch, batch] = k.split("|");
    const subjects = [...new Set(items.map((m) => m.subject).filter(Boolean))];
    const n = items.length;
    const result = await pushToClass(
      { branch, batch: Number(batch) },
      {
        title: n === 1 ? "1 new upload today" : `${n} new uploads today`,
        body: n === 1 ? `${items[0].title}${items[0].subject ? ` (${items[0].subject})` : ""}` : subjects.length ? `In ${list(subjects)}.` : "Open Study materials to see them.",
        url: "/resources",
        tag: `digest-${branch}-${batch}`,
      }
    );
    out.push({ class: `${branch} ${batch}`, uploads: n, sent: result.sent || 0 });
  }
  if (fresh.length) await Material.updateMany({ _id: { $in: fresh.map((m) => m._id) } }, { $set: { digestedAt: now } }, { timestamps: false });
  return { classes: out };
}
