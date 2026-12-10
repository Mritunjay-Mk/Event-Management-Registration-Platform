import type { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";
import type { ApiResponse, CampaignAudienceDto, CampaignDto, CampaignsListResponse, CreateCampaignInput, CampaignAudienceQuery } from "@ems/shared";
import { AppError } from "../middleware/errorHandler.js";
import { EmailCampaign } from "../models/EmailCampaign.js";
import { Contact } from "../models/Contact.js";
import { env } from "../config/env.js";
import { sendMarketingEmail } from "../services/mailer.js";
import { createUnsubscribeToken, readUnsubscribeToken } from "../services/campaignUnsubscribe.js";

function serializeCampaign(campaign: {
  _id: { toString(): string }; subject: string; body: string;
  recipientCount: number; sentCount: number; failedCount: number;
  status: CampaignDto["status"]; completedAt?: Date | null; createdAt: Date;
  audienceStatus: CampaignDto["audienceStatus"]; audienceTag: string;
}): CampaignDto {
  return {
    id: campaign._id.toString(), subject: campaign.subject, body: campaign.body,
    recipientCount: campaign.recipientCount, sentCount: campaign.sentCount,
    failedCount: campaign.failedCount, status: campaign.status,
    audienceStatus: campaign.audienceStatus ?? "all", audienceTag: campaign.audienceTag ?? "",
    completedAt: campaign.completedAt ? new Date(campaign.completedAt).toISOString() : null,
    createdAt: new Date(campaign.createdAt).toISOString(),
  };
}

export async function listCampaigns(req: Request, res: Response<ApiResponse<CampaignsListResponse>>, next: NextFunction): Promise<void> {
  try {
    if (!req.org) throw new AppError("Authentication required", 401);
    const [campaigns, total] = await Promise.all([
      EmailCampaign.find({ orgId: req.org._id }).sort({ createdAt: -1 }).limit(100).lean(),
      EmailCampaign.countDocuments({ orgId: req.org._id }),
    ]);
    res.status(200).json({ success: true, data: { campaigns: campaigns.map(serializeCampaign), total } });
  } catch (error) { next(error); }
}

export async function getCampaignAudience(req: Request, res: Response<ApiResponse<CampaignAudienceDto>>, next: NextFunction): Promise<void> {
  try {
    if (!req.org) throw new AppError("Authentication required", 401);
    const query = req.query as unknown as CampaignAudienceQuery;
    const filter: Record<string, unknown> = { orgId: req.org._id, emailMarketingConsent: true };
    if (query.status !== "all") filter.status = query.status;
    if (query.tag) filter.tags = query.tag;
    const [consentedContacts, tags] = await Promise.all([
      Contact.countDocuments(filter),
      Contact.distinct("tags", { orgId: req.org._id, emailMarketingConsent: true }),
    ]);
    res.status(200).json({ success: true, data: { consentedContacts, availableTags: tags.filter((tag): tag is string => typeof tag === "string").sort((a, b) => a.localeCompare(b)) } });
  } catch (error) { next(error); }
}

export async function createCampaign(req: Request, res: Response<ApiResponse<{ campaign: CampaignDto }>>, next: NextFunction): Promise<void> {
  try {
    if (!req.org) throw new AppError("Authentication required", 401);
    const input = req.body as CreateCampaignInput;
    const campaign = await EmailCampaign.create({ orgId: req.org._id, subject: input.subject, body: input.body, audienceStatus: input.audienceStatus, audienceTag: input.audienceTag, status: "draft" });
    res.status(201).json({ success: true, data: { campaign: serializeCampaign(campaign) } });
  } catch (error) { next(error); }
}

export async function sendCampaign(req: Request, res: Response<ApiResponse<{ campaign: CampaignDto }>>, next: NextFunction): Promise<void> {
  try {
    if (!req.org) throw new AppError("Authentication required", 401);
    if (!mongoose.isValidObjectId(req.params.id)) throw new AppError("Campaign not found", 404);
    if (!env.RESEND_API_KEY || !env.CAMPAIGN_EMAIL_FROM) throw new AppError("Campaign email is not configured. Set RESEND_API_KEY and CAMPAIGN_EMAIL_FROM to a verified sender.", 503);
    if (!env.JWT_SECRET) throw new AppError("Unsubscribe security is not configured. Set JWT_SECRET on the server.", 503);

    const campaign = await EmailCampaign.findOneAndUpdate(
      { _id: req.params.id, orgId: req.org._id, status: "draft" },
      { $set: { status: "sending" } },
      { new: true }
    );
    if (!campaign) throw new AppError("Campaign is missing, already sent, or currently sending.", 409);

    const recipientFilter: Record<string, unknown> = { orgId: req.org._id, emailMarketingConsent: true };
    if (campaign.audienceStatus !== "all") recipientFilter.status = campaign.audienceStatus;
    if (campaign.audienceTag) recipientFilter.tags = campaign.audienceTag;
    const contacts = await Contact.find(recipientFilter)
      .select("_id email")
      .limit(101)
      .lean();
    if (contacts.length === 0) {
      await EmailCampaign.updateOne({ _id: campaign._id, orgId: req.org._id, status: "sending" }, { $set: { status: "draft" } });
      throw new AppError("No contacts have opted in to marketing emails. Record consent in Contacts CRM first.", 400);
    }
    if (contacts.length > 100) {
      await EmailCampaign.updateOne({ _id: campaign._id, orgId: req.org._id, status: "sending" }, { $set: { status: "draft" } });
      throw new AppError("This campaign audience exceeds the 100-recipient send limit. Narrow the opted-in CRM audience before sending.", 400);
    }

    let sentCount = 0;
    let failedCount = 0;
    const baseUrl = env.CLIENT_URL.replace(/\/+$/, "");
    for (let index = 0; index < contacts.length; index += 5) {
      const batch = contacts.slice(index, index + 5);
      const results = await Promise.allSettled(batch.map((contact) => {
        const token = createUnsubscribeToken({ orgId: req.org!._id.toString(), contactId: contact._id.toString() });
        return sendMarketingEmail({
          to: contact.email,
          subject: campaign.subject,
          body: campaign.body,
          organizationName: req.org!.name,
          unsubscribeUrl: `${baseUrl}/unsubscribe?token=${encodeURIComponent(token)}`,
        });
      }));
      for (let offset = 0; offset < results.length; offset += 1) {
        const result = results[offset]!;
        if (result.status === "fulfilled") sentCount += 1;
        else {
          failedCount += 1;
          console.error("[campaign] delivery failed", {
            campaignId: campaign._id.toString(),
            error: result.reason instanceof Error ? result.reason.name : "UnknownError",
          });
        }
      }
      await EmailCampaign.updateOne({ _id: campaign._id, orgId: req.org._id, status: "sending" }, { $set: { recipientCount: contacts.length, sentCount, failedCount } });
    }

    const status: CampaignDto["status"] = failedCount === 0 ? "sent" : sentCount === 0 ? "failed" : "partial";
    const finished = await EmailCampaign.findOneAndUpdate(
      { _id: campaign._id, orgId: req.org._id, status: "sending" },
      { $set: { status, recipientCount: contacts.length, sentCount, failedCount, completedAt: new Date() } },
      { new: true }
    );
    if (!finished) throw new AppError("Campaign delivery status could not be finalized. Check its status before retrying.", 500);
    res.status(200).json({ success: true, data: { campaign: serializeCampaign(finished) } });
  } catch (error) { next(error); }
}

export async function unsubscribeFromCampaign(req: Request, res: Response<ApiResponse<{ unsubscribed: boolean }>>, next: NextFunction): Promise<void> {
  try {
    const token = typeof req.body?.token === "string" ? req.body.token : "";
    const payload = readUnsubscribeToken(token);
    if (!payload) throw new AppError("This unsubscribe link is invalid.", 400);
    await Contact.updateOne({ _id: payload.contactId, orgId: payload.orgId }, { $set: { emailMarketingConsent: false, emailMarketingConsentAt: null } });
    res.status(200).json({ success: true, data: { unsubscribed: true } });
  } catch (error) { next(error); }
}
