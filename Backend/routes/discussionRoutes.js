import express from "express";
import {
  getDiscussions,
  getDiscussionById,
  createDiscussion,
  addComment,
  deleteDiscussion,
  deleteComment,
  updateDiscussion,
  updateComment,
  react,
  setTyping,
  getLive,
} from "../controllers/discussionController.js";
import { authMiddleware } from "../middleware/authMiddleware.js";

const router = express.Router();

// Logged-in users: list their batch's discussions
router.get("/", authMiddleware, getDiscussions);

// Logged-in users: one discussion from their batch
router.get("/:id", authMiddleware, getDiscussionById);

// Students: Create discussion
router.post("/", authMiddleware, createDiscussion);

// Students: Add comment
router.post("/:id/comment", authMiddleware, addComment);

// react to the question or a reply (WhatsApp-style)
router.post("/:id/react", authMiddleware, react);

// "is typing…" and new replies showing up without a refresh
router.post("/:id/typing", authMiddleware, setTyping);
router.get("/:id/live", authMiddleware, getLive);

// Author or CR: delete a thread, or one reply
// the author fixes their question or reply
router.put("/:id", authMiddleware, updateDiscussion);
router.put("/:id/comments/:commentId", authMiddleware, updateComment);

router.delete("/:id", authMiddleware, deleteDiscussion);
router.delete("/:id/comments/:commentId", authMiddleware, deleteComment);

export default router;
