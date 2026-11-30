import express from "express";
import { getOverview } from "../controllers/ownerController.js";
import { listFeedback, updateFeedback } from "../controllers/feedbackController.js";
import { listOwnerAnnouncements, createOwnerAnnouncement, deleteOwnerAnnouncement } from "../controllers/ownerAnnouncementController.js";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { ownerOnly } from "../middleware/roleMiddleware.js";

const router = express.Router();

// Owner dashboard (platform-wide totals) — owner accounts only
router.get("/overview", authMiddleware, ownerOnly, getOverview);

// Feedback inbox: issues / improvements / comments sent from the app
router.get("/feedback", authMiddleware, ownerOnly, listFeedback);
router.put("/feedback/:id", authMiddleware, ownerOnly, updateFeedback);

// Owner announcements: pinned on every student's dashboard until they tap "Got it"
router.get("/announcements", authMiddleware, ownerOnly, listOwnerAnnouncements);
router.post("/announcements", authMiddleware, ownerOnly, createOwnerAnnouncement);
router.delete("/announcements/:id", authMiddleware, ownerOnly, deleteOwnerAnnouncement);

export default router;
