import { Router } from "express";
import { campaignAudienceQuerySchema, createCampaignSchema } from "@ems/shared";
import {
  createCampaign,
  getCampaignAudience,
  listCampaigns,
  sendCampaign,
} from "../controllers/campaign.controller.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { validate } from "../middleware/validate.js";

const router = Router();

router.use(requireAuth);
router.get("/", listCampaigns);
router.get("/audience", validate(campaignAudienceQuerySchema, "query"), getCampaignAudience);
router.post("/", validate(createCampaignSchema), createCampaign);
router.post("/:id/send", sendCampaign);

export default router;
