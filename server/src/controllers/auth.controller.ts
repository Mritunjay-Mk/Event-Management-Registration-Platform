import bcrypt from "bcryptjs";
import type { NextFunction, Request, Response } from "express";
import type {
  ApiResponse,
  AuthOrganization,
  LoginInput,
  SignupInput,
  UpdateOrganizationProfileInput,
} from "@ems/shared";
import { uploadBufferToCloudinary } from "../config/cloudinary.js";
import { AppError } from "../middleware/errorHandler.js";
import { Organization, type IOrganization } from "../models/Organization.js";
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

export async function signup(
  req: Request,
  res: Response<ApiResponse<{ organization: AuthOrganization }>>,
  next: NextFunction
): Promise<void> {
  try {
    const { name, email, phone, password, description } = req.body as SignupInput;

    const existingOrg = await Organization.findOne({ email }).lean();
    if (existingOrg) {
      throw new AppError("An organization with this email already exists", 409);
    }

    let logoUrl = "";
    if (req.file) {
      const uploaded = await uploadBufferToCloudinary(
        req.file.buffer,
        "event-platform/logos"
      );
      logoUrl = uploaded.url;
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const org = await Organization.create({
      name,
      email,
      phone,
      passwordHash,
      logoUrl,
      description: description ?? "",
      role: "org",
      isActive: true,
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
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function login(
  req: Request,
  res: Response<ApiResponse<{ organization: AuthOrganization }>>,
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
