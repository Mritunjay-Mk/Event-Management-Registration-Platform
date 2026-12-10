import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { z } from "zod";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const serverEnvPath = path.resolve(__dirname, "../../.env");

if (fs.existsSync(serverEnvPath)) {
  dotenv.config({ path: serverEnvPath });
} else {
  dotenv.config();
}

function isValidEmailAddressOrDisplaySender(value: string): boolean {
  const trimmed = value.trim();
  const angleMatch = /^[^<>]*<([^<>]+)>$/.exec(trimmed);
  const emailPart = angleMatch ? angleMatch[1]!.trim() : trimmed;
  return z.string().email().safeParse(emailPart).success;
}

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(5000),
  CLIENT_URL: z.string().url().default("http://localhost:5173").refine((value) => {
    const parsedUrl = new URL(value);
    return parsedUrl.pathname === "/" && !parsedUrl.search && !parsedUrl.hash;
  }, "CLIENT_URL must be an origin without a path, query, or fragment"),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),
  MONGODB_URI: z.string().optional().default(""),
  JWT_SECRET: z.string().optional().default(""),
  CLOUDINARY_CLOUD_NAME: z.string().optional().default(""),
  CLOUDINARY_API_KEY: z.string().optional().default(""),
  CLOUDINARY_API_SECRET: z.string().optional().default(""),
  RESEND_API_KEY: z.string().optional().default(""),
  EMAIL_FROM: z.string().trim().default("onboarding@resend.dev").refine(isValidEmailAddressOrDisplaySender, "Invalid email sender address"),
  CAMPAIGN_EMAIL_FROM: z.string().trim().default("").refine((value) => value === "" || isValidEmailAddressOrDisplaySender(value), "Enter a valid campaign sender address"),
  RAZORPAY_KEY_ID: z.string().optional().default(""),
  RAZORPAY_KEY_SECRET: z.string().optional().default(""),
  NVIDIA_API_KEY: z.string().optional().default(""),
  NVIDIA_MODEL: z.string().trim().min(1).default("nvidia/nemotron-3.5-bolt-e4b"),
}).superRefine((values, context) => {
  const production = values.NODE_ENV === "production";
  const cloudinaryCredentials = [values.CLOUDINARY_CLOUD_NAME, values.CLOUDINARY_API_KEY, values.CLOUDINARY_API_SECRET].filter(Boolean).length;
  if (production) {
    if (!/^mongodb(?:\+srv)?:\/\//i.test(values.MONGODB_URI) || /<[^>]+>|replace[-_ ]?me|example/i.test(values.MONGODB_URI)) context.addIssue({ code: z.ZodIssueCode.custom, path: ["MONGODB_URI"], message: "Set a real MongoDB connection URI in production" });
    if (values.JWT_SECRET.trim().length < 32 || /your[-_ ]?secret|replace[-_ ]?me|example/i.test(values.JWT_SECRET)) context.addIssue({ code: z.ZodIssueCode.custom, path: ["JWT_SECRET"], message: "JWT_SECRET must be a real secret of at least 32 characters in production" });
    if (!values.RESEND_API_KEY.trim().startsWith("re_") || /your[-_ ]?api|replace[-_ ]?me|example/i.test(values.RESEND_API_KEY)) context.addIssue({ code: z.ZodIssueCode.custom, path: ["RESEND_API_KEY"], message: "Set a real Resend API key in production" });
    if (!values.CAMPAIGN_EMAIL_FROM.trim()) context.addIssue({ code: z.ZodIssueCode.custom, path: ["CAMPAIGN_EMAIL_FROM"], message: "CAMPAIGN_EMAIL_FROM must be set to your verified sender to enable campaigns in production" });
    if (!values.NVIDIA_API_KEY.trim() || /your[-_ ]?key|replace[-_ ]?me|example/i.test(values.NVIDIA_API_KEY)) context.addIssue({ code: z.ZodIssueCode.custom, path: ["NVIDIA_API_KEY"], message: "Set a real NVIDIA_API_KEY in production" });
    if (cloudinaryCredentials !== 3 || /your[-_ ]?key|replace[-_ ]?me|example/i.test(`${values.CLOUDINARY_CLOUD_NAME} ${values.CLOUDINARY_API_KEY} ${values.CLOUDINARY_API_SECRET}`)) context.addIssue({ code: z.ZodIssueCode.custom, path: ["CLOUDINARY_API_SECRET"], message: "Set real Cloudinary credentials for production image uploads" });
    if (!values.RAZORPAY_KEY_ID.startsWith("rzp_live_") || !values.RAZORPAY_KEY_SECRET.trim() || /your[-_ ]?key|replace[-_ ]?me|example/i.test(values.RAZORPAY_KEY_SECRET)) context.addIssue({ code: z.ZodIssueCode.custom, path: ["RAZORPAY_KEY_ID"], message: "Production payments require a live Razorpay key ID and matching server-side secret" });
    if (/localhost|127\.0\.0\.1/i.test(values.CLIENT_URL) || new URL(values.CLIENT_URL).protocol !== "https:") context.addIssue({ code: z.ZodIssueCode.custom, path: ["CLIENT_URL"], message: "CLIENT_URL must use your public HTTPS origin in production" });
    if (/onboarding@resend\.dev/i.test(values.EMAIL_FROM)) context.addIssue({ code: z.ZodIssueCode.custom, path: ["EMAIL_FROM"], message: "Set EMAIL_FROM to an address on your verified sending domain in production" });
  }

  if (cloudinaryCredentials !== 0 && cloudinaryCredentials !== 3) context.addIssue({ code: z.ZodIssueCode.custom, path: ["CLOUDINARY_API_SECRET"], message: "Set all three Cloudinary values, or leave all three empty" });

  if (Boolean(values.RAZORPAY_KEY_ID) !== Boolean(values.RAZORPAY_KEY_SECRET)) context.addIssue({ code: z.ZodIssueCode.custom, path: ["RAZORPAY_KEY_SECRET"], message: "Set both Razorpay credentials, or leave both empty" });
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("[env] Invalid environment variables:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
