import express from "express";
import { register, login, getProfile, updateProfile, changePassword, setDisplayName } from "../controllers/authController.js";
import { authMiddleware, authWithAccount } from "../middleware/authMiddleware.js";

const router = express.Router();

// Public routes
router.post("/register", register);
router.post("/login", login);
// GET /rules is in server.js: it needs no database
// Protected route (requires token)
router.get("/me", authWithAccount, getProfile);
router.put("/profile", authMiddleware, updateProfile);
router.put("/password", authMiddleware, changePassword);
router.put("/display-name", authMiddleware, setDisplayName);

export default router;
