import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema({
  message: { type: String, required: true },
  audience: { type: String, default: "All Users" },
  // announcements reach only the publishing CR's branch + batch
  branch: { type: String },
  batch: { type: Number },
  priority: { type: Boolean, default: false },
  createdBy: { type: String },
  createdAt: { type: Date, default: Date.now },
  // set when the CR edits it afterwards (students see "edited")
  editedAt: { type: Date },
  readBy: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  // Announcements from the site owner (the main admin). They have no branch/batch: every class
  // the site is open to gets them, pinned at the top of the dashboard until each student taps "Got it".
  fromOwner: { type: Boolean, default: false },
  title: { type: String },
  dismissedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
});

notificationSchema.index({ branch: 1, batch: 1, createdAt: -1 });
notificationSchema.index({ fromOwner: 1, createdAt: -1 });

export default mongoose.model("Notification", notificationSchema);
