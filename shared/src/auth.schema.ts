import { z } from "zod";

export const signupSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Organization name must be at least 2 characters")
    .max(100, "Organization name is too long"),
  email: z.string().trim().email("Enter a valid email address").toLowerCase(),
  phone: z
    .string()
    .trim()
    .min(7, "Phone number must be at least 7 characters")
    .max(20, "Phone number is too long")
    .regex(/^[+\d\s()-]+$/, "Enter a valid phone number"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(100, "Password is too long"),
  description: z
    .string()
    .trim()
    .max(500, "Description must be 500 characters or less")
    .optional()
    .default(""),
});

export const otpCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, "Enter the 6-digit OTP code");

export const signupSendOtpSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Organization name must be at least 2 characters")
    .max(100, "Organization name is too long"),
  email: z.string().trim().email("Enter a valid email address").toLowerCase(),
});

export const signupWithOtpSchema = signupSchema.extend({
  otp: otpCodeSchema,
});

export const forgotPasswordRequestSchema = z.object({
  email: z.string().trim().email("Enter a valid email address").toLowerCase(),
});

export const verifyResetOtpSchema = z.object({
  email: z.string().trim().email("Enter a valid email address").toLowerCase(),
  otp: otpCodeSchema,
});

export const resetPasswordWithOtpSchema = z.object({
  email: z.string().trim().email("Enter a valid email address").toLowerCase(),
  otp: otpCodeSchema,
  newPassword: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(100, "Password is too long"),
});

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address").toLowerCase(),
  password: z.string().min(1, "Password is required"),
});

export type SignupInput = z.infer<typeof signupSchema>;
export type SignupSendOtpInput = z.infer<typeof signupSendOtpSchema>;
export type SignupWithOtpInput = z.infer<typeof signupWithOtpSchema>;
export type ForgotPasswordRequestInput = z.infer<
  typeof forgotPasswordRequestSchema
>;
export type VerifyResetOtpInput = z.infer<typeof verifyResetOtpSchema>;
export type ResetPasswordWithOtpInput = z.infer<
  typeof resetPasswordWithOtpSchema
>;
export type LoginInput = z.infer<typeof loginSchema>;

export interface OtpIssuedResponse {
  email: string;
  expiresInSeconds: number;
  resendCooldownSeconds: number;
  message?: string;
}

export const updateOrganizationProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Organization name must be at least 2 characters")
    .max(100, "Organization name is too long"),
  phone: z
    .string()
    .trim()
    .min(7, "Phone number must be at least 7 characters")
    .max(20, "Phone number is too long")
    .regex(/^[+\d\s()-]+$/, "Enter a valid phone number"),
  description: z
    .string()
    .trim()
    .max(500, "Description must be 500 characters or less")
    .optional()
    .default(""),
});

export type UpdateOrganizationProfileInput = z.infer<
  typeof updateOrganizationProfileSchema
>;

export type OrganizationRole = "org" | "admin";

export interface AuthOrganization {
  id: string;
  name: string;
  email: string;
  phone: string;
  logoUrl: string;
  description: string;
  role: OrganizationRole;
  isActive: boolean;
  createdAt: string;
}
