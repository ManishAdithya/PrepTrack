import mongoose from "mongoose";

// Read-only credentials for the external owner report (/api/analytics/owner-report).
// Only a SHA-256 hash of each token is stored; the token itself is shown to the owner once.
// A credential can read the report and nothing else: it is not a user account and has no JWT.
const ReportingCredentialSchema = new mongoose.Schema(
  {
    name: { type: String, default: "External assistant", trim: true, maxlength: 60 },
    prefix: { type: String, required: true }, // first characters of the token, to tell credentials apart
    hash: { type: String, required: true, unique: true }, // sha256(token), hex
    scope: { type: String, enum: ["owner-report:read"], default: "owner-report:read" },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    expiresAt: { type: Date, default: null },
    revokedAt: { type: Date, default: null },
    revokedReason: { type: String, default: "" }, // "revoked", "rotated"
    replacedBy: { type: mongoose.Schema.Types.ObjectId, default: null },
    lastUsedAt: { type: Date, default: null },
    useCount: { type: Number, default: 0 },
  },
  { timestamps: true, versionKey: false }
);

export default mongoose.model("ReportingCredential", ReportingCredentialSchema);
