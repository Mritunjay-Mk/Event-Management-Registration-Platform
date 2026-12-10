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

function isValidOrigin(value: string): boolean {
  try {
    const parsedUrl = new URL(value.trim());
    return (
      (parsedUrl.protocol === "http:" || parsedUrl.protocol === "https:") &&
      parsedUrl.pathname === "/" &&
      !parsedUrl.search &&
      !parsedUrl.hash
    );
  } catch {
    return false;
  }
}

function normalizeOrigin(value: string): string {
  return new URL(value.trim()).origin;
}

function resolveCookieSameSite(options: {
  nodeEnv: "development" | "test" | "production";
  configured: "auto" | "lax" | "strict" | "none";
  clientOrigin: string;
  corsAllowedOrigins: string[];
}): "lax" | "strict" | "none" {
  if (options.configured !== "auto") {
    return options.configured;
  }
  if (options.nodeEnv !== "production") {
    return "lax";
  }

  const renderExternalUrl = process.env.RENDER_EXTERNAL_URL?.trim();
  if (renderExternalUrl && isValidOrigin(renderExternalUrl)) {
    const backendOrigin = normalizeOrigin(renderExternalUrl);
    if (
      options.clientOrigin !== backendOrigin ||
      options.corsAllowedOrigins.some((origin) => origin !== backendOrigin)
    ) {
      return "none";
    }
  }

  return "lax";
}

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(5000),
  CLIENT_URL: z
    .string()
    .trim()
    .default("http://localhost:5173")
    .refine(isValidOrigin, "CLIENT_URL must be an origin without a path, query, or fragment")
    .transform(normalizeOrigin),
  CORS_ALLOWED_ORIGINS: z
    .string()
    .optional()
    .default("")
    .refine(
      (value) =>
        value
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean)
          .every(isValidOrigin),
      "CORS_ALLOWED_ORIGINS must be comma-separated HTTP/HTTPS origins without paths"
    )
    .transform((value) =>
      Array.from(
        new Set(
          value
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean)
            .map(normalizeOrigin)
        )
      )
    ),
  TRUST_PROXY_HOPS: z.preprocess(
    (value) => (value === undefined || value === "" ? (process.env.RENDER === "true" ? 1 : 0) : value),
    z.coerce.number().int().min(0).max(10)
  ),
  COOKIE_SAME_SITE: z.enum(["auto", "lax", "strict", "none"]).default("auto"),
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
  RAZORPAY_ALLOW_TEST_IN_PRODUCTION: z.preprocess(
    (value) => String(value ?? "false").trim().toLowerCase() === "true",
    z.boolean()
  ),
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
    const hasAllowedRazorpayKey = values.RAZORPAY_ALLOW_TEST_IN_PRODUCTION
      ? values.RAZORPAY_KEY_ID.startsWith("rzp_live_") || values.RAZORPAY_KEY_ID.startsWith("rzp_test_")
      : values.RAZORPAY_KEY_ID.startsWith("rzp_live_");
    if (!hasAllowedRazorpayKey || !values.RAZORPAY_KEY_SECRET.trim() || /your[-_ ]?key|replace[-_ ]?me|example/i.test(values.RAZORPAY_KEY_SECRET)) context.addIssue({ code: z.ZodIssueCode.custom, path: ["RAZORPAY_KEY_ID"], message: "Production payments require a live Razorpay key ID (or RAZORPAY_ALLOW_TEST_IN_PRODUCTION=true with rzp_test_) and matching server-side secret" });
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

if (parsed.data.NODE_ENV === "production" && parsed.data.RAZORPAY_ALLOW_TEST_IN_PRODUCTION && parsed.data.RAZORPAY_KEY_ID.startsWith("rzp_test_")) {
  console.warn("[env] Razorpay test mode (rzp_test_) is enabled in production.");
}

export const env = {
  ...parsed.data,
  AUTH_COOKIE_SAME_SITE: resolveCookieSameSite({
    nodeEnv: parsed.data.NODE_ENV,
    configured: parsed.data.COOKIE_SAME_SITE,
    clientOrigin: parsed.data.CLIENT_URL,
    corsAllowedOrigins: parsed.data.CORS_ALLOWED_ORIGINS,
  }),
};
