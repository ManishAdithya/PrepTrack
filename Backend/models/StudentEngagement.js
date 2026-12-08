import mongoose from "mongoose";

// Lifetime activity of one student, for retention. Daily Activity rows expire after 120 days;
// this keeps just the list of active days (and days with a meaningful academic action), so cohort
// retention never loses its history. One row per student; at most one array entry per day.
const StudentEngagementSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    days: { type: [String], default: [] }, // India-time days the student was seen
    meaningfulDays: { type: [String], default: [] }, // days with a meaningful academic action
    firstActiveDay: String,
    lastActiveDay: String,
    lastActiveAt: Date,
  },
  { versionKey: false }
);

export default mongoose.model("StudentEngagement", StudentEngagementSchema);
