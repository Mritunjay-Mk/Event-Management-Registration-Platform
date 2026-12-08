import { Router } from "express";
import rateLimit from "express-rate-limit";
import { publicRegisterBodySchema } from "@ems/shared";
import {
  getPublicEventBySlug,
  getPublicRegistrationConfirmation,
  registerForPublicEvent,
} from "../controllers/public.controller.js";
import { validate } from "../middleware/validate.js";

const router = Router();

const registerRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: "Too many registration attempts. Please try again in 15 minutes.",
  },
});

router.get("/events/:slug", getPublicEventBySlug);
router.post(
  "/events/:slug/register",
  registerRateLimiter,
  validate(publicRegisterBodySchema),
  registerForPublicEvent
);
router.get(
  "/events/:slug/registrations/:registrationId",
  getPublicRegistrationConfirmation
);

export default router;
