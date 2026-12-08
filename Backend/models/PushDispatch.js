import mongoose from "mongoose";

// One notification sent through the push services (a single pushTo call). The counts are what the
// push services (FCM, Mozilla, Apple) answered: "accepted" means the service took the message,
// not that the device showed it. Only students' devices are counted; owner devices are left out.
const PushDispatchSchema = new mongoose.Schema(
  {
    at: { type: Date, default: Date.now },
    kind: { type: String, default: "other" }, // announcement, exam, forum, reply, upload, digest, reminder, test, other
    audience: { type: String, enum: ["students", "owner", "mixed"], default: "students" },
    attempted: { type: Number, default: 0 }, // student devices tried
    accepted: { type: Number, default: 0 }, // push service answered 2xx
    failed: { type: Number, default: 0 }, // push service error (not 404/410)
    expired: { type: Number, default: 0 }, // 404/410: subscription gone, marked expired
    timedOut: { type: Number, default: 0 }, // no answer before the 8 s limit
    students: { type: Number, default: 0 }, // distinct students targeted
    clicks: { type: Number, default: 0 }, // distinct devices that tapped it
    errorCodes: { type: mongoose.Schema.Types.Mixed, default: {} }, // { "500": 2 }
    clickTracked: { type: Boolean, default: true },
  },
  { versionKey: false }
);

// a year of per-notification detail; daily totals are kept in the dashboard's charts as they are read
PushDispatchSchema.index({ at: 1 }, { expireAfterSeconds: 400 * 86400, name: "ttl_at" });

export default mongoose.model("PushDispatch", PushDispatchSchema);
