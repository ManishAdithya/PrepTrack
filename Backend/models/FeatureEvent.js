import mongoose from "mongoose";

// One row per feature, event, person and India-time day, with how many times it happened.
// Unique students = distinct userIds; total events = sum of count. Owner accounts are never stored.
const FeatureEventSchema = new mongoose.Schema(
  {
    feature: { type: String, required: true },
    event: { type: String, required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    day: { type: String, required: true }, // "2026-12-08" (IST)
    role: String, // "student" or "admin" (CR)
    branch: String,
    batch: Number,
    count: { type: Number, default: 1 },
    firstAt: Date,
    lastAt: Date,
  },
  { versionKey: false }
);

FeatureEventSchema.index({ feature: 1, event: 1, userId: 1, day: 1 }, { unique: true });
FeatureEventSchema.index({ feature: 1, day: 1 });

export default mongoose.model("FeatureEvent", FeatureEventSchema);
