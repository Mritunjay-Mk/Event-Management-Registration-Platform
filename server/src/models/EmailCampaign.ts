import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface IEmailCampaign extends Document {
  _id: mongoose.Types.ObjectId;
  orgId: mongoose.Types.ObjectId;
  subject: string;
  body: string;
  recipientCount: number;
  sentCount: number;
  failedCount: number;
  createdAt: Date;
}

const emailCampaignSchema = new Schema<IEmailCampaign>(
  {
    orgId: {
      type: Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      index: true,
    },
    subject: {
      type: String,
      required: true,
      trim: true,
    },
    body: {
      type: String,
      required: true,
    },
    recipientCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    sentCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    failedCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    versionKey: false,
  }
);

export const EmailCampaign: Model<IEmailCampaign> =
  mongoose.models.EmailCampaign ||
  mongoose.model<IEmailCampaign>("EmailCampaign", emailCampaignSchema);
