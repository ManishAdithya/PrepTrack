import express from "express";
import {
  createNotification,
  updateNotification,
  getNotifications,
  markAsRead,
  dismissNotification,
} from "../controllers/notificationController.js";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { adminOnly } from "../middleware/roleMiddleware.js";

const router = express.Router();

// Admin can publish announcements
router.post("/create", authMiddleware, adminOnly, createNotification);

// A CR edits one of their class's announcements
router.put("/:id", authMiddleware, adminOnly, updateNotification);

// Students and admins can view announcements
router.get("/", authMiddleware, getNotifications);

// Mark as read
router.post("/:id/read", authMiddleware, markAsRead);

// "Got it" on an owner announcement pinned to the dashboard
router.post("/:id/dismiss", authMiddleware, dismissNotification);

export default router;
