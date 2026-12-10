import { Router } from "express";
import rateLimit from "express-rate-limit";
import { postChatbotMessage } from "./chatbot.controller.js";
import { chatbotMessageSchema } from "./chatbot.schema.js";
import { validate } from "../middleware/validate.js";
import { optionalOrgAuth } from "./optionalOrgAuth.js";

const router = Router();
router.use(optionalOrgAuth);
router.use(rateLimit({
  windowMs: 60_000,
  limit: 12,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.org?._id.toString() ?? req.ip ?? "unknown",
  message: { success: false, error: "Too many chatbot messages. Please wait a minute and try again." },
}));
router.post("/chat", validate(chatbotMessageSchema), postChatbotMessage);

export default router;
