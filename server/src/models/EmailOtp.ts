import mongoose, { Schema, type Document, type Model } from "mongoose";

export type OtpPurpose = "signup" | "forgot_password" | "event_registration";

export interface IEmailOtp extends Document {
  _id: mongoose.Types.ObjectId;
  email: string;
  purpose: OtpPurpose;
  scopeKey: string;
  codeHash: string;
  attempts: number;
  lastSentAt: Date;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const emailOtpSchema = new Schema<IEmailOtp>(
  {
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    purpose: {
      type: String,
      enum: ["signup", "forgot_password", "event_registration"],
      required: true,
    },
    scopeKey: {
      type: String,
      default: "",
      trim: true,
    },
    codeHash: {
      type: String,
      required: true,
    },
    attempts: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastSentAt: {
      type: Date,
      default: Date.now,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

emailOtpSchema.index(
  { email: 1, purpose: 1, scopeKey: 1 },
  { unique: true }
);
emailOtpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const EmailOtp: Model<IEmailOtp> =
  mongoose.models.EmailOtp ||
  mongoose.model<IEmailOtp>("EmailOtp", emailOtpSchema);
