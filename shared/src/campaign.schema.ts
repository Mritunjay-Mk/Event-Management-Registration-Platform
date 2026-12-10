import { z } from "zod";
import { CONTACT_STATUSES } from "./crm.schema.js";

export const createCampaignSchema = z.object({
  subject: z.string().trim().min(1).max(120).refine((value) => !/[\r\n]/.test(value), "Subject cannot contain line breaks"),
  body: z.string().trim().min(1).max(10000),
  audienceStatus: z.enum(["all", ...CONTACT_STATUSES]).default("all"),
  audienceTag: z.string().trim().max(40).optional().default(""),
});

export type CreateCampaignInput = z.infer<typeof createCampaignSchema>;

export interface CampaignDto {
  id: string;
  subject: string;
  body: string;
  recipientCount: number;
  sentCount: number;
  failedCount: number;
  status: "draft" | "sending" | "sent" | "partial" | "failed";
  completedAt: string | null;
  audienceStatus: "all" | (typeof CONTACT_STATUSES)[number];
  audienceTag: string;
  createdAt: string;
}

export interface CampaignsListResponse {
  campaigns: CampaignDto[];
  total: number;
}

export interface CampaignAudienceDto { consentedContacts: number; availableTags: string[] }

export const campaignAudienceQuerySchema = z.object({
  status: z.enum(["all", ...CONTACT_STATUSES]).optional().default("all"),
  tag: z.string().trim().max(40).optional().default(""),
});
export type CampaignAudienceQuery = z.infer<typeof campaignAudienceQuerySchema>;

export const campaignUnsubscribeSchema = z.object({ token: z.string().min(1).max(1000) });
