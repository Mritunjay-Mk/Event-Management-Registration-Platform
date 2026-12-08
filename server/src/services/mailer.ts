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
        <p style="margin:0 0 6px;font-size:13px;"><strong>Ticket:</strong> ${safeTicket} (Free)</p>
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
