import { Resend } from "resend";
import type { RegistrationConfirmationDto } from "@ems/shared";
import { env } from "../config/env.js";

let resendClient: Resend | null = null;

function getResendClient(): Resend | null {
  if (!env.RESEND_API_KEY) {
    return null;
  }
  if (!resendClient) {
    resendClient = new Resend(env.RESEND_API_KEY);
  }
  return resendClient;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface SendEmailInput {
  to: string | string[];
  subject: string;
  html: string;
}

export async function sendEmail({
  to,
  subject,
  html,
}: SendEmailInput): Promise<{ id?: string; mode: "resend" | "console" }> {
  const client = getResendClient();
  const from = env.EMAIL_FROM || "onboarding@resend.dev";

  if (!client) {
    if (env.NODE_ENV === "production") {
      throw new Error("Transactional email is not configured. Set RESEND_API_KEY before sending verification codes.");
    }
    console.log("[mailer] RESEND_API_KEY missing; logging email to console:", {
      from,
      to,
      subject,
      htmlPreview: html.replace(/\s+/g, " ").slice(0, 320),
    });
    return { mode: "console" };
  }

  const { data, error } = await client.emails.send({
    from,
    to,
    subject,
    html,
  });

  if (error) {
    throw new Error(error.message || "Resend delivery failed");
  }

  return { id: data?.id, mode: "resend" };
}

export async function sendMarketingEmail({
  to,
  subject,
  body,
  organizationName,
  unsubscribeUrl,
}: {
  to: string;
  subject: string;
  body: string;
  organizationName: string;
  unsubscribeUrl: string;
}): Promise<void> {
  if (!env.RESEND_API_KEY || !env.CAMPAIGN_EMAIL_FROM) {
    throw new Error("Campaign email requires RESEND_API_KEY and CAMPAIGN_EMAIL_FROM");
  }
  const client = getResendClient();
  if (!client) throw new Error("Campaign email provider is unavailable");
  const safeBody = escapeHtml(body).replace(/\r?\n/g, "<br>");
  const html = `<div style="font-family:Arial,sans-serif;color:#0f172a;line-height:1.6;max-width:640px;margin:auto;padding:24px"><p>${safeBody}</p><hr style="border:0;border-top:1px solid #e2e8f0;margin:28px 0 16px"><p style="font-size:12px;color:#64748b">Sent by ${escapeHtml(organizationName)}. You received this because you opted in to organization updates.</p><p style="font-size:12px"><a href="${escapeHtml(unsubscribeUrl)}" style="color:#4f46e5">Unsubscribe from these emails</a></p></div>`;
  const { error } = await client.emails.send({ from: env.CAMPAIGN_EMAIL_FROM, to, subject, html });
  if (error) throw new Error(error.message || "Email delivery failed");
}

function formatIstEventDate(iso: string | null): string {
  if (!iso) return "Date TBD";
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(new Date(iso));
}

export async function sendRegistrationConfirmationEmail(
  confirmation: RegistrationConfirmationDto
): Promise<void> {
  const safeName = escapeHtml(confirmation.name);
  const safeRegId = escapeHtml(confirmation.registrationId);
  const safeEventName = escapeHtml(confirmation.event.name);
  const safeTicket = escapeHtml(confirmation.ticketCategoryName);
  const safeDate = escapeHtml(formatIstEventDate(confirmation.event.date));
  const safeTime = confirmation.event.startTime
    ? `${escapeHtml(confirmation.event.startTime)} - ${escapeHtml(confirmation.event.endTime)} IST`
    : "Time TBD";

  const locationHtml =
    confirmation.event.mode === "online"
      ? confirmation.event.onlineLink
        ? `Online Event (<a href="${escapeHtml(confirmation.event.onlineLink)}" style="color:#4f46e5;">Join Link</a>)`
        : "Online Event"
      : escapeHtml(confirmation.event.venue || "Offline Venue");

  const html = `
  <div style="font-family:Inter,Arial,sans-serif;background:#f8fafc;padding:24px;color:#0f172a;">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:28px;">
      <p style="margin:0 0 8px;font-size:12px;font-weight:600;color:#4f46e5;text-transform:uppercase;letter-spacing:0.04em;">Registration Confirmed</p>
      <h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;">You're registered for ${safeEventName}</h1>
      <p style="margin:0 0 20px;font-size:14px;color:#475569;">Hi ${safeName}, your free registration has been confirmed. Keep your registration ID handy for event check-in.</p>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:16px;margin-bottom:20px;">
        <p style="margin:0 0 8px;font-size:12px;color:#64748b;">Registration ID</p>
        <p style="margin:0 0 14px;font-size:18px;font-weight:700;font-family:monospace;color:#0f172a;">${safeRegId}</p>
        <p style="margin:0 0 6px;font-size:13px;"><strong>Ticket:</strong> ${safeTicket} × ${confirmation.quantity}</p>
        <p style="margin:0 0 6px;font-size:13px;"><strong>Date:</strong> ${safeDate}</p>
        <p style="margin:0 0 6px;font-size:13px;"><strong>Time:</strong> ${safeTime}</p>
        <p style="margin:0;font-size:13px;"><strong>Location:</strong> ${locationHtml}</p>
      </div>
      <p style="margin:0;font-size:12px;color:#64748b;">Questions? Contact ${escapeHtml(confirmation.event.organizer.name || "the organizer")} at ${escapeHtml(confirmation.event.organizer.email || "")}.</p>
    </div>
  </div>`;

  await sendEmail({
    to: confirmation.email,
    subject: `Registration Confirmed: ${confirmation.event.name} (${confirmation.registrationId})`,
    html,
  });
}

export interface SendOtpEmailInput {
  to: string;
  otp: string;
  purpose: "signup" | "forgot_password" | "event_registration";
  contextLabel?: string;
  expiresMinutes: number;
}

const OTP_EMAIL_COPY: Record<
  SendOtpEmailInput["purpose"],
  { eyebrow: string; title: string; lead: (label: string) => string; subject: string }
> = {
  signup: {
    eyebrow: "Account Verification",
    title: "Verify your organization email",
    lead: (label) =>
      label
        ? `Enter this 6-digit verification code to complete creating your organization account for <strong>${escapeHtml(label)}</strong>.`
        : "Enter this 6-digit verification code to complete your organization signup.",
    subject: "Verify your EventCraft organization account",
  },
  forgot_password: {
    eyebrow: "Password Reset",
    title: "Reset your EventCraft password",
    lead: (label) =>
      label
        ? `We received a password reset request for <strong>${escapeHtml(label)}</strong>. Use the code below to continue.`
        : "We received a password reset request for your EventCraft account. Use the code below to continue.",
    subject: "EventCraft password reset verification code",
  },
  event_registration: {
    eyebrow: "Registration Verification",
    title: "Confirm your email to register",
    lead: (label) =>
      label
        ? `Enter this 6-digit code to verify your email and complete your registration for <strong>${escapeHtml(label)}</strong>.`
        : "Enter this 6-digit code to verify your email and complete your event registration.",
    subject: "Your event registration verification code",
  },
};

export async function sendOtpEmail({
  to,
  otp,
  purpose,
  contextLabel = "",
  expiresMinutes,
}: SendOtpEmailInput): Promise<void> {
  const copy = OTP_EMAIL_COPY[purpose];
  const safeOtp = escapeHtml(otp);
  const safeSubject =
    purpose === "event_registration" && contextLabel
      ? `${copy.subject}: ${contextLabel}`
      : copy.subject;

  const html = `
  <div style="font-family:Inter,Arial,sans-serif;background:#f8fafc;padding:24px;color:#0f172a;">
    <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:28px;">
      <p style="margin:0 0 8px;font-size:12px;font-weight:600;color:#4f46e5;text-transform:uppercase;letter-spacing:0.04em;">${copy.eyebrow}</p>
      <h1 style="margin:0 0 12px;font-size:21px;line-height:1.3;">${copy.title}</h1>
      <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#475569;">${copy.lead(contextLabel)}</p>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:18px;text-align:center;margin-bottom:20px;">
        <p style="margin:0 0 6px;font-size:11px;font-weight:600;color:#64748b;text-transform:uppercase;letter-spacing:0.06em;">One-Time Verification Code</p>
        <p style="margin:0;font-size:30px;font-weight:700;letter-spacing:0.22em;font-family:monospace;color:#0f172a;">${safeOtp}</p>
      </div>
      <p style="margin:0 0 6px;font-size:12px;color:#64748b;">This code expires in ${expiresMinutes} minutes.</p>
      <p style="margin:0;font-size:12px;color:#94a3b8;">If you didn't request this code, you can safely ignore this email.</p>
    </div>
  </div>`;

  await sendEmail({
    to,
    subject: safeSubject,
    html,
  });
}
