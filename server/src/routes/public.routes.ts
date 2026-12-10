import { Router } from "express";
import {
  publicRegisterBodySchema,
  publicSendRegistrationOtpBodySchema,
  publicCreatePaymentOrderSchema,
  publicEventSearchQuerySchema,
  campaignUnsubscribeSchema,
} from "@ems/shared";
import {
  getPublicEventBySlug,
  searchPublicEvents,
  createPublicPaymentOrder,
  getPublicRegistrationConfirmation,
  registerForPublicEvent,
  sendEventRegistrationOtp,
} from "../controllers/public.controller.js";
import { unsubscribeFromCampaign } from "../controllers/campaign.controller.js";
import {
  otpSendRateLimiter,
  otpVerifyRateLimiter,
  publicReadRateLimiter,
  registerRateLimiter,
} from "../middleware/rateLimiter.js";
import { validate } from "../middleware/validate.js";

const router = Router();

router.post("/campaigns/unsubscribe", publicReadRateLimiter, validate(campaignUnsubscribeSchema), unsubscribeFromCampaign);

router.get(
  "/events/search",
  publicReadRateLimiter,
  validate(publicEventSearchQuerySchema, "query"),
  searchPublicEvents
);
router.get("/events/:slug", publicReadRateLimiter, getPublicEventBySlug);
router.post(
  "/events/:slug/payment-order",
  registerRateLimiter,
  otpVerifyRateLimiter,
  validate(publicCreatePaymentOrderSchema),
  createPublicPaymentOrder
);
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
