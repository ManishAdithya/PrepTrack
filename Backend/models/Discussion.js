import mongoose from "mongoose";
import { isPtEmoji } from "../config/ptEmojis.js";

// WhatsApp-style reactions: one per person per message (reacting again swaps or removes it).
// Any single emoji is allowed (the six quick ones plus the full panel behind "+"),
// and PrepTrack's own emojis as their ":pt-<id>:" shortcode.
export const isEmoji = (s) =>
  isPtEmoji(s) ||
  (typeof s === "string" &&
  s.length <= 16 &&
  /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator}{2})(?:️|⃣|\p{Emoji_Modifier}|‍\p{Extended_Pictographic}️?)*$/u.test(s));
const reactionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    name: String, // shown in "who reacted" (the owner appears as "Admin")
    emoji: { type: String, required: true, validate: isEmoji },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const commentSchema = new mongoose.Schema({
  author: String,
  // who wrote it (display names can change, so "your own comment" is decided by this)
  authorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  text: String,
  // written by the site owner (the main admin): shown with an "Admin" badge
  byOwner: { type: Boolean, default: false },
  // deleted by its author or a CR: the text is cleared and it shows as "Comment removed"
  removed: { type: Boolean, default: false },
  reactions: { type: [reactionSchema], default: [] },
  createdAt: { type: Date, default: Date.now },
  // set when its author fixes it afterwards (shown as "edited")
  editedAt: { type: Date },
});

const discussionSchema = new mongoose.Schema({
  title: { type: String, required: true },
  body: { type: String },
  author: { type: String, required: true },
  authorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  byOwner: { type: Boolean, default: false },
  branch: { type: String },
  batch: { type: Number },
  tags: { type: [String], default: [] },
  comments: { type: [commentSchema], default: [] },
  reactions: { type: [reactionSchema], default: [] }, // on the question itself
  commentsCount: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
  editedAt: { type: Date }, // set when its author fixes the question afterwards
});

discussionSchema.index({ branch: 1, batch: 1, createdAt: -1 }); // a class's forum, newest first

export default mongoose.model("Discussion", discussionSchema);
