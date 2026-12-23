import mongoose from "mongoose";
import Notification from "../models/Notification.js";
import { scopeOf } from "../config/community.js";
import { pushAnnouncement } from "../utils/push.js";
import { runInBackground } from "../utils/background.js";

// A CR publishes an announcement. It reaches only the CR's own branch + batch,
// whatever audience label is chosen.
export const createNotification = async (req, res) => {
  try {
    const { message, audience, priority } = req.body;
    if (!message || !String(message).trim()) {
      return res.status(400).json({ message: "Announcement can't be empty" });
    }
    const note = await Notification.create({
      message,
      audience: audience || "All Users",
      priority: !!priority,
      createdBy: req.user.name,
      ...scopeOf(req.user),
    });
    runInBackground("Announcement notification", () => pushAnnouncement(note, req.user.id));
    res.status(201).json(shape(note, req.user.id));
  } catch (err) {
    console.error("Create Notification Error:", err);
    res.status(500).json({ message: "Error creating announcement" });
  }
};

// A CR fixes one of their class's announcements (a typo, a wrong date). Students see it marked
// "edited"; no new notification goes out, so fixing a typo doesn't ping the whole class again.
export const updateNotification = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) return res.status(404).json({ message: "Announcement not found" });
    const message = String(req.body.message || "").trim();
    if (!message) return res.status(400).json({ message: "Announcement can't be empty" });
    if (message.length > 500) return res.status(400).json({ message: "Keep it under 500 characters" });

    const note = await Notification.findOne({ _id: id, fromOwner: { $ne: true }, ...scopeOf(req.user) });
    if (!note) return res.status(404).json({ message: "Announcement not found" });
    const changed = message !== note.message || (typeof req.body.priority === "boolean" && req.body.priority !== note.priority);
    if (changed) {
      note.message = message;
      if (typeof req.body.priority === "boolean") note.priority = req.body.priority;
      note.editedAt = new Date();
      await note.save();
    }
    res.json(shape(note, req.user.id));
  } catch (err) {
    console.error("Update Notification Error:", err);
    res.status(500).json({ message: "Error updating announcement" });
  }
};

// An announcement as the app sees it, with "read" and "dismissed" for this user
const shape = (n, userId) => ({
  id: n._id,
  message: n.message,
  audience: n.audience ?? "All Users",
  priority: !!n.priority,
  createdBy: n.createdBy,
  createdAt: n.createdAt,
  editedAt: n.editedAt || null,
  read: (n.readBy || []).some((id) => String(id) === String(userId)),
  fromOwner: !!n.fromOwner,
  title: n.title || "",
  dismissed: (n.dismissedBy || []).some((id) => String(id) === String(userId)),
});

// What a user receives: their own batch's announcements, plus the owner's (which go to every class)
const inbox = (user) => ({ $or: [scopeOf(user), { fromOwner: true }] });

// Students and CRs get their own batch's announcements and the owner's
export const getNotifications = async (req, res) => {
  try {
    const userId = req.user.id;

    const notifications = await Notification.find(inbox(req.user)).sort({ createdAt: -1 }).lean();

    const formatted = notifications.map((n) => shape(n, userId));

    res.status(200).json(formatted);
  } catch (err) {
    console.error("Get Notifications Error:", err);
    res.status(500).json({ message: "Error fetching notifications" });
  }
};

export const markAsRead = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(404).json({ message: "Notification not found" });
    }

    const note = await Notification.findOneAndUpdate(
      { _id: id, ...inbox(req.user) },
      { $addToSet: { readBy: userId } },
      { new: true }
    );

    if (!note) return res.status(404).json({ message: "Notification not found" });

    res.status(200).json({ message: "Notification marked as read" });
  } catch (err) {
    console.error("Mark Read Error:", err);
    res.status(500).json({ message: "Error marking as read" });
  }
};

// "Got it" on an owner announcement: it leaves this student's dashboard (it stays in the bell list)
export const dismissNotification = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) return res.status(404).json({ message: "Announcement not found" });
    const note = await Notification.findOneAndUpdate(
      { _id: id, fromOwner: true },
      { $addToSet: { dismissedBy: req.user.id, readBy: req.user.id } },
      { new: true }
    );
    if (!note) return res.status(404).json({ message: "Announcement not found" });
    res.json({ message: "Dismissed" });
  } catch (err) {
    console.error("Dismiss Notification Error:", err);
    res.status(500).json({ message: "Error dismissing announcement" });
  }
};
