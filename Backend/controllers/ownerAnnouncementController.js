import mongoose from "mongoose";
import Notification from "../models/Notification.js";
import { pushAnnouncement } from "../utils/push.js";
import { runInBackground } from "../utils/background.js";
import User from "../models/User.js";
import { openClasses, inClasses } from "../config/community.js";

// Owner announcements: pinned at the top of every student's dashboard until they tap "Got it".
// They go to every class the site is open to, so they carry no branch/batch.

const members = async () => {
  const users = await User.find({ ...inClasses(openClasses()), isOwner: { $ne: true } }, { _id: 1 }).lean();
  return new Set(users.map((u) => String(u._id)));
};

export const listOwnerAnnouncements = async (req, res) => {
  try {
    const [notes, ids] = await Promise.all([Notification.find({ fromOwner: true }).sort({ createdAt: -1 }).lean(), members()]);
    res.json({
      students: ids.size,
      announcements: notes.map((n) => ({
        _id: n._id,
        title: n.title || "",
        message: n.message,
        createdAt: n.createdAt,
        // how many current students tapped "Got it"
        seen: (n.dismissedBy || []).filter((id) => ids.has(String(id))).length,
      })),
    });
  } catch (err) {
    console.error("List Owner Announcements Error:", err);
    res.status(500).json({ message: "Error loading announcements" });
  }
};

export const createOwnerAnnouncement = async (req, res) => {
  try {
    const title = String(req.body.title || "").trim().slice(0, 100);
    const message = String(req.body.message || "").trim().slice(0, 1000);
    if (!title) return res.status(400).json({ message: "Add a title" });
    if (!message) return res.status(400).json({ message: "Add a message" });
    const note = await Notification.create({
      title,
      message,
      fromOwner: true,
      audience: "Everyone",
      createdBy: req.user.name,
    });
    runInBackground("Announcement notification", () => pushAnnouncement(note));
    res.status(201).json({ _id: note._id, title, message, createdAt: note.createdAt, seen: 0 });
  } catch (err) {
    console.error("Create Owner Announcement Error:", err);
    res.status(500).json({ message: "Error publishing announcement" });
  }
};

// Removing it takes it off every dashboard and out of every bell list
export const deleteOwnerAnnouncement = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: "Announcement not found" });
    const gone = await Notification.findOneAndDelete({ _id: req.params.id, fromOwner: true });
    if (!gone) return res.status(404).json({ message: "Announcement not found" });
    res.json({ message: "Announcement removed" });
  } catch (err) {
    console.error("Delete Owner Announcement Error:", err);
    res.status(500).json({ message: "Error removing announcement" });
  }
};
