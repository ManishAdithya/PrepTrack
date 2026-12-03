import { examName } from "./examName.js";
import Exam from "../models/Exam.js";
import { pushToClass } from "./push.js";

// The evening before an exam, its class gets a notification: "Exam tomorrow: Power Electronics Quiz".
// Run once a day by Vercel Cron (vercel.json -> /api/cron/daily). Each exam is reminded once
// per date, so running it twice in a day sends nothing new, and a rescheduled exam is reminded again.

const IST_OFFSET = 330 * 60 * 1000; // India is UTC+5:30 all year

// [start, end) of tomorrow in India time, as real instants
export function tomorrowInIndia(now = new Date()) {
  const ist = new Date(now.getTime() + IST_OFFSET);
  const start = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + 1) - IST_OFFSET;
  return [new Date(start), new Date(start + 86400000)];
}

const time = (d) => new Date(d).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

export async function sendExamReminders(now = new Date()) {
  const [from, to] = tomorrowInIndia(now);
  const exams = await Exam.find({ date: { $gte: from, $lt: to } }).sort({ date: 1 });
  const out = [];
  for (const e of exams) {
    const key = e.date.toISOString();
    if (e.remindedFor === key) continue; // already reminded for this date
    const facts = [time(e.date), e.venue, e.durationMinutes ? `${e.durationMinutes} min` : "", e.maxMarks ? `${e.maxMarks} marks` : ""].filter(Boolean).join(" · ");
    const result = await pushToClass(e, {
      title: `Exam tomorrow: ${examName(e)}`,
      body: `${facts}. All the best!`,
      url: "/#exams",
      tag: `exam-${e._id}`,
      urgent: true,
    });
    e.remindedFor = key;
    await e.save();
    out.push({ exam: `${e.branch} ${e.batch} · ${examName(e)}`, at: key, sent: result.sent || 0 });
  }
  return { day: from.toISOString(), reminded: out };
}
