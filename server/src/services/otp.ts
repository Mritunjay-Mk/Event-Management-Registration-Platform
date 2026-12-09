import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { AppError } from "../middleware/errorHandler.js";
import { EmailOtp, type OtpPurpose } from "../models/EmailOtp.js";
import { sendOtpEmail } from "./mailer.js";

export const OTP_TTL_SECONDS = 10 * 60;
export const OTP_RESEND_COOLDOWN_SECONDS = 60;
const OTP_MAX_ATTEMPTS = 5;

export interface IssueOtpInput {
  email: string;
  purpose: OtpPurpose;
  scopeKey?: string;
  contextLabel?: string;
}

export async function issueOtp({
  email,
  purpose,
  scopeKey = "",
  contextLabel = "",
}: IssueOtpInput): Promise<{
  email: string;
  expiresInSeconds: number;
  resendCooldownSeconds: number;
}> {
  const normalizedEmail = email.trim().toLowerCase();
  const normalizedScope = scopeKey.trim();
  const now = Date.now();

  const existing = await EmailOtp.findOne({
    email: normalizedEmail,
    purpose,
    scopeKey: normalizedScope,
  }).lean();

  if (existing && new Date(existing.expiresAt).getTime() > now) {
    const elapsedMs = now - new Date(existing.lastSentAt).getTime();
    const cooldownMs = OTP_RESEND_COOLDOWN_SECONDS * 1000;
    if (elapsedMs < cooldownMs) {
      const waitSeconds = Math.max(1, Math.ceil((cooldownMs - elapsedMs) / 1000));
      throw new AppError(
        `Please wait ${waitSeconds}s before requesting a new verification code.`,
        429
      );
    }
  }

  const code = crypto.randomInt(100000, 1000000).toString();
  const codeHash = await bcrypt.hash(code, 10);

  await sendOtpEmail({
    to: normalizedEmail,
    otp: code,
    purpose,
    contextLabel,
    expiresMinutes: Math.round(OTP_TTL_SECONDS / 60),
  });

  await EmailOtp.findOneAndUpdate(
    {
      email: normalizedEmail,
      purpose,
      scopeKey: normalizedScope,
    },
    {
      $set: {
        codeHash,
        attempts: 0,
        lastSentAt: new Date(now),
        expiresAt: new Date(now + OTP_TTL_SECONDS * 1000),
      },
    },
    { upsert: true, new: true }
  );

  return {
    email: normalizedEmail,
    expiresInSeconds: OTP_TTL_SECONDS,
    resendCooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
  };
}

export interface VerifyOtpInput {
  email: string;
  purpose: OtpPurpose;
  scopeKey?: string;
  otp: string;
  consume: boolean;
}

export async function verifyOtpCode({
  email,
  purpose,
  scopeKey = "",
  otp,
  consume,
}: VerifyOtpInput): Promise<void> {
  const normalizedEmail = email.trim().toLowerCase();
  const normalizedScope = scopeKey.trim();

  const record = await EmailOtp.findOne({
    email: normalizedEmail,
    purpose,
    scopeKey: normalizedScope,
  });

  if (!record || record.expiresAt.getTime() <= Date.now()) {
    if (record) {
      await EmailOtp.deleteOne({ _id: record._id });
    }
    throw new AppError(
      "Verification code is invalid or has expired. Please request a new OTP.",
      400
    );
  }

  if (record.attempts >= OTP_MAX_ATTEMPTS) {
    await EmailOtp.deleteOne({ _id: record._id });
    throw new AppError(
      "Too many invalid OTP attempts. Please request a new verification code.",
      429
    );
  }

  const matches = await bcrypt.compare(otp.trim(), record.codeHash);
  if (!matches) {
    await EmailOtp.updateOne(
      { _id: record._id },
      { $inc: { attempts: 1 } }
    );
    throw new AppError(
      "Invalid verification code. Please check your email and try again.",
      400
    );
  }

  if (consume) {
    await EmailOtp.deleteOne({ _id: record._id });
  }
}
