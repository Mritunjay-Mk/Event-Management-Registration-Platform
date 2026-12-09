import { Router } from "express";
import {
  publicRegisterBodySchema,
  publicSendRegistrationOtpBodySchema,
} from "@ems/shared";
import {
  getPublicEventBySlug,
  getPublicRegistrationConfirmation,
  registerForPublicEvent,
  sendEventRegistrationOtp,
} from "../controllers/public.controller.js";
import {
  otpSendRateLimiter,
  otpVerifyRateLimiter,
  publicReadRateLimiter,
  registerRateLimiter,
} from "../middleware/rateLimiter.js";
import { validate } from "../middleware/validate.js";

const router = Router();

router.get("/events/:slug", publicReadRateLimiter, getPublicEventBySlug);
router.post(
  "/events/:slug/send-otp",
  registerRateLimiter,
  otpSendRateLimiter,
  validate(publicSendRegistrationOtpBodySchema),
  sendEventRegistrationOtp
);
router.post(
  "/events/:slug/register",
  registerRateLimiter,
  otpVerifyRateLimiter,
  validate(publicRegisterBodySchema),
  registerForPublicEvent
);
router.get(
  "/events/:slug/registrations/:registrationId",
  publicReadRateLimiter,
  getPublicRegistrationConfirmation
);

export default router;
