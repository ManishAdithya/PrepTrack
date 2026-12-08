import mongoose from "mongoose";

// One row per student per day (India time): that they opened the app, and what they did.
// Sign-ins alone undercount activity, because a sign-in lasts 7 days and most visits don't sign in again.
const ActivitySchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    day: { type: String, required: true }, // "2026-12-01"
    // counts by kind: visit, open, upload, helpful, report, post, reply, feedback, moderate
    actions: { type: mongoose.Schema.Types.Mixed, default: {} },
    firstAt: Date,
    lastAt: Date,
    pwa: Boolean, // opened in the installed app (standalone) that day (owner analytics; set from Dec 2026)
  },
  { versionKey: false }
);

ActivitySchema.index({ userId: 1, day: 1 }, { unique: true });
ActivitySchema.index({ day: 1 });
// rows older than 120 days are removed automatically
ActivitySchema.index({ lastAt: 1 }, { expireAfterSeconds: 120 * 86400 });

export default mongoose.model("Activity", ActivitySchema);
