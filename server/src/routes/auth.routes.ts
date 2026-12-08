import { Router } from "express";
import rateLimit from "express-rate-limit";
import {
  loginSchema,
  signupSchema,
  updateOrganizationProfileSchema,
} from "@ems/shared";
import {
  getMe,
  login,
  logout,
  signup,
  updateProfile,
} from "../controllers/auth.controller.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { uploadSingleImage } from "../middleware/upload.js";
import { validate } from "../middleware/validate.js";

const router = Router();

const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: "Too many authentication attempts. Please try again in 15 minutes.",
  },
});

router.post(
  "/signup",
  authRateLimiter,
  uploadSingleImage("logo"),
  validate(signupSchema),
  signup
);

router.post("/login", authRateLimiter, validate(loginSchema), login);
router.post("/logout", logout);
router.get("/me", requireAuth, getMe);
router.patch(
  "/profile",
  requireAuth,
  uploadSingleImage("logo"),
  validate(updateOrganizationProfileSchema),
  updateProfile
);

export default router;
