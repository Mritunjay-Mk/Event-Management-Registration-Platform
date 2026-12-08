import type { NextFunction, Request, Response } from "express";
import { Organization, type IOrganization } from "../models/Organization.js";
import { AUTH_COOKIE_NAME, verifyAuthToken } from "../utils/jwt.js";
import { AppError } from "./errorHandler.js";

declare global {
  namespace Express {
    interface Request {
      org?: IOrganization;
    }
  }
}

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = req.cookies?.[AUTH_COOKIE_NAME];
    if (!token || typeof token !== "string") {
      throw new AppError("Authentication required", 401);
    }

    const payload = verifyAuthToken(token);
    const org = await Organization.findById(payload.orgId).select("-passwordHash");

    if (!org) {
      throw new AppError("Authentication required", 401);
    }

    if (!org.isActive) {
      throw new AppError("Your organization account has been deactivated", 403);
    }

    req.org = org;
    next();
  } catch (error) {
    if (error instanceof AppError) {
      next(error);
      return;
    }
    next(new AppError("Invalid or expired session", 401));
  }
}
