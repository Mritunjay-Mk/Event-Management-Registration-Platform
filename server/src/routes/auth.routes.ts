import { Router } from "express";
import {
  forgotPasswordRequestSchema,
  loginSchema,
  resetPasswordWithOtpSchema,
  signupSendOtpSchema,
  signupWithOtpSchema,
  updateOrganizationProfileSchema,
  verifyResetOtpSchema,
} from "@ems/shared";
import {
  forgotPassword,
  getMe,
  login,
  logout,
  resetPassword,
  sendSignupOtp,
  signup,
  updateProfile,
  verifyResetOtp,
} from "../controllers/auth.controller.js";
import {
  authRateLimiter,
  otpSendRateLimiter,
  otpVerifyRateLimiter,
} from "../middleware/rateLimiter.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { uploadSingleImage } from "../middleware/upload.js";
import { validate } from "../middleware/validate.js";

const router = Router();

router.post(
  "/signup/send-otp",
  otpSendRateLimiter,
  validate(signupSendOtpSchema),
  sendSignupOtp
);

router.post(
  "/signup",
  authRateLimiter,
  otpVerifyRateLimiter,
  uploadSingleImage("logo"),
  validate(signupWithOtpSchema),
  signup
);

router.post("/login", authRateLimiter, validate(loginSchema), login);
router.post(
  "/forgot-password",
  otpSendRateLimiter,
  validate(forgotPasswordRequestSchema),
  forgotPassword
);
router.post(
  "/verify-reset-otp",
  otpVerifyRateLimiter,
  validate(verifyResetOtpSchema),
  verifyResetOtp
);
router.post(
  "/reset-password",
  otpVerifyRateLimiter,
  validate(resetPasswordWithOtpSchema),
  resetPassword
);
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
