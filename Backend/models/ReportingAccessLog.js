import mongoose from "mongoose";

// One row per request to the external owner report, accepted or refused. Never the token,
// the Authorization header or a request body: only which credential (by prefix), what was asked
// for (the allowed query fields), the answer's status and time, and a masked address.
const ReportingAccessLogSchema = new mongoose.Schema(
  {
    at: { type: Date, default: Date.now },
    credentialId: { type: mongoose.Schema.Types.ObjectId, default: null },
    credentialPrefix: { type: String, default: "" },
    endpoint: { type: String, default: "" }, // "GET /api/analytics/owner-report/history"
    query: { type: mongoose.Schema.Types.Mixed, default: {} },
    status: Number,
    outcome: { type: String, default: "" }, // ok, unauthorized, rate_limited, bad_request, error, https_required
    ms: Number,
    ip: { type: String, default: "" }, // masked: 203.0.113.x
    userAgent: { type: String, default: "" },
  },
  { versionKey: false }
);

ReportingAccessLogSchema.index({ at: -1 });
ReportingAccessLogSchema.index({ credentialId: 1, at: -1 });
ReportingAccessLogSchema.index({ at: 1 }, { expireAfterSeconds: 90 * 86400, name: "ttl_at" });

export default mongoose.model("ReportingAccessLog", ReportingAccessLogSchema);
