import express from "express";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { getStatus, recordEvent } from "../controllers/pyqLensController.js";

const router = express.Router();

// PYQ Lens × PrepTrack (docs/PYQ_LENS.md): the dashboard card's state, decided on the server,
// and the teaser's genuine interactions for the owner analytics
router.get("/status", authMiddleware, getStatus);
router.post("/events", authMiddleware, recordEvent);

export default router;
