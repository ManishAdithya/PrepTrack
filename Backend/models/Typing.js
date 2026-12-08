import mongoose from "mongoose";

// "Divya is typing…" in a forum thread. One row per person per thread, refreshed every few seconds
// while they type and removed when they send or stop. A row older than a few seconds no longer
// counts (see TYPING_FRESH_MS), and MongoDB clears stale rows on its own after a minute.
const TypingSchema = new mongoose.Schema(
  {
    discussionId: { type: mongoose.Schema.Types.ObjectId, ref: "Discussion", required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    name: String, // as shown in the thread ("Admin" for the owner)
    byOwner: { type: Boolean, default: false },
    at: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

TypingSchema.index({ discussionId: 1, userId: 1 }, { unique: true });
TypingSchema.index({ at: 1 }, { expireAfterSeconds: 60 });

export default mongoose.model("Typing", TypingSchema);
