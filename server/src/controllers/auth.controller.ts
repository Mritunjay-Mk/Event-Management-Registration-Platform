import bcrypt from "bcryptjs";
import type { NextFunction, Request, Response } from "express";
import type {
  ApiResponse,
  AuthOrganization,
  ForgotPasswordRequestInput,
  LoginInput,
  OtpIssuedResponse,
  ResetPasswordWithOtpInput,
  SignupSendOtpInput,
  SignupWithOtpInput,
  UpdateOrganizationProfileInput,
  VerifyResetOtpInput,
} from "@ems/shared";
import { uploadBufferToCloudinary } from "../config/cloudinary.js";
import { AppError } from "../middleware/errorHandler.js";
import { Organization, type IOrganization } from "../models/Organization.js";
import { issueOtp, verifyOtpCode } from "../services/otp.js";
import {
  AUTH_COOKIE_NAME,
  getAuthCookieOptions,
  getClearAuthCookieOptions,
  signAuthToken,
} from "../utils/jwt.js";

export function serializeOrganization(org: IOrganization): AuthOrganization {
  return {
    id: org._id.toString(),
    name: org.name,
    email: org.email,
    phone: org.phone,
    logoUrl: org.logoUrl,
    description: org.description,
    role: org.role,
    isActive: org.isActive,
    createdAt: org.createdAt.toISOString(),
  };
}

export async function sendSignupOtp(
  req: Request,
  res: Response<ApiResponse<OtpIssuedResponse>>,
  next: NextFunction
): Promise<void> {
  try {
    const { name, email } = req.body as SignupSendOtpInput;

    const existingOrg = await Organization.findOne({ email }).lean();
    if (existingOrg) {
      throw new AppError("An organization with this email already exists", 409);
    }

    const issued = await issueOtp({
      email,
      purpose: "signup",
      contextLabel: name,
    });

    res.status(200).json({
      success: true,
      data: {
        ...issued,
        message: "Verification OTP sent to your email.",
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function signup(
  req: Request,
  res: Response<ApiResponse<{ organization: AuthOrganization; token: string }>>,
  next: NextFunction
): Promise<void> {
  try {
    const { name, email, phone, password, description, otp } =
      req.body as SignupWithOtpInput;

    const existingOrg = await Organization.findOne({ email }).lean();
    if (existingOrg) {
      throw new AppError("An organization with this email already exists", 409);
    }

    await verifyOtpCode({
      email,
      purpose: "signup",
      otp,
      consume: true,
    });

    const [uploadedLogo, passwordHash] = await Promise.all([
      req.file
        ? uploadBufferToCloudinary(req.file.buffer, "event-platform/logos")
        : Promise.resolve(null),
      bcrypt.hash(password, 12),
    ]);

    const logoUrl = uploadedLogo?.url ?? "";

    const org = await Organization.create({
      name,
      email,
      phone,
      passwordHash,
      logoUrl,
      description: description ?? "",
      role: "org",
      isActive: true,
      isEmailVerified: true,
    });

    const token = signAuthToken({
      orgId: org._id.toString(),
      role: org.role,
    });

    res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions());
    res.status(201).json({
      success: true,
      data: {
        organization: serializeOrganization(org),
        token,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function login(
  req: Request,
  res: Response<ApiResponse<{ organization: AuthOrganization; token: string }>>,
  next: NextFunction
): Promise<void> {
  try {
    const { email, password } = req.body as LoginInput;

    const org = await Organization.findOne({ email }).select("+passwordHash");
    if (!org) {
      throw new AppError("Invalid email or password", 401);
    }

    const isMatch = await bcrypt.compare(password, org.passwordHash);
    if (!isMatch) {
      throw new AppError("Invalid email or password", 401);
    }

    if (!org.isActive) {
      throw new AppError("Your organization account has been deactivated", 403);
    }

    const token = signAuthToken({
      orgId: org._id.toString(),
      role: org.role,
    });

    res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions());
    res.status(200).json({
      success: true,
      data: {
        organization: serializeOrganization(org),
        token,
      },
    });
  } catch (error) {
    next(error);
  }
}

export function logout(
  _req: Request,
  res: Response<ApiResponse<{ message: string }>>
): void {
  res.clearCookie(AUTH_COOKIE_NAME, getClearAuthCookieOptions());
  res.status(200).json({
    success: true,
    data: { message: "Logged out successfully" },
  });
}

export function getMe(
  req: Request,
  res: Response<ApiResponse<{ organization: AuthOrganization }>>,
  next: NextFunction
): void {
  if (!req.org) {
    next(new AppError("Authentication required", 401));
    return;
  }

  res.status(200).json({
    success: true,
    data: {
      organization: serializeOrganization(req.org),
    },
  });
}

export async function updateProfile(
  req: Request,
  res: Response<ApiResponse<{ organization: AuthOrganization }>>,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.org) {
      throw new AppError("Authentication required", 401);
    }

    const { name, phone, description } =
      req.body as UpdateOrganizationProfileInput;

    req.org.name = name.trim();
    req.org.phone = phone.trim();
    req.org.description = (description ?? "").trim();

    if (req.file) {
      const uploaded = await uploadBufferToCloudinary(
        req.file.buffer,
        "event-platform/logos"
      );
      req.org.logoUrl = uploaded.url;
    }

    await req.org.save();

    res.status(200).json({
      success: true,
      data: {
        organization: serializeOrganization(req.org),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function forgotPassword(
  req: Request,
  res: Response<ApiResponse<OtpIssuedResponse>>,
  next: NextFunction
): Promise<void> {
  try {
    const { email } = req.body as ForgotPasswordRequestInput;
    const org = await Organization.findOne({ email })
      .select("name isActive")
      .lean();

    if (org && org.isActive) {
      const issued = await issueOtp({
        email,
        purpose: "forgot_password",
        contextLabel: org.name,
      });

      res.status(200).json({
        success: true,
        data: {
          ...issued,
          message:
            "If an organization account exists for this email, a 6-digit verification code has been sent.",
        },
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: {
        email,
        expiresInSeconds: 600,
        resendCooldownSeconds: 60,
        message:
          "If an organization account exists for this email, a 6-digit verification code has been sent.",
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function verifyResetOtp(
  req: Request,
  res: Response<ApiResponse<{ verified: boolean }>>,
  next: NextFunction
): Promise<void> {
  try {
    const { email, otp } = req.body as VerifyResetOtpInput;
    const org = await Organization.findOne({ email }).select("isActive").lean();

    if (!org || !org.isActive) {
      throw new AppError(
        "Verification code is invalid or has expired. Please request a new OTP.",
        400
      );
    }

    await verifyOtpCode({
      email,
      purpose: "forgot_password",
      otp,
      consume: false,
    });

    res.status(200).json({
      success: true,
      data: { verified: true },
    });
  } catch (error) {
    next(error);
  }
}

export async function resetPassword(
  req: Request,
  res: Response<ApiResponse<{ message: string }>>,
  next: NextFunction
): Promise<void> {
  try {
    const { email, otp, newPassword } = req.body as ResetPasswordWithOtpInput;
    const org = await Organization.findOne({ email }).select("+passwordHash");

    if (!org || !org.isActive) {
      throw new AppError(
        "Verification code is invalid or has expired. Please request a new OTP.",
        400
      );
    }

    await verifyOtpCode({
      email,
      purpose: "forgot_password",
      otp,
      consume: true,
    });

    org.passwordHash = await bcrypt.hash(newPassword, 12);
    await org.save();

    res.clearCookie(AUTH_COOKIE_NAME, getClearAuthCookieOptions());
    res.status(200).json({
      success: true,
      data: {
        message: "Password reset successfully. Please sign in with your new password.",
      },
    });
  } catch (error) {
    next(error);
  }
}
