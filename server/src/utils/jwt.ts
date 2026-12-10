import type { CookieOptions, Request } from "express";
import jwt from "jsonwebtoken";
import type { OrganizationRole } from "@ems/shared";
import { env } from "../config/env.js";
import { AppError } from "../middleware/errorHandler.js";

export const AUTH_COOKIE_NAME = "ems_token";

export interface AuthTokenPayload {
  orgId: string;
  role: OrganizationRole;
}

function getJwtSecret(): string {
  if (!env.JWT_SECRET) {
    throw new AppError("JWT_SECRET is not configured in server/.env", 500);
  }
  return env.JWT_SECRET;
}

export function signAuthToken(payload: AuthTokenPayload): string {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: "7d" });
}

export function verifyAuthToken(token: string): AuthTokenPayload {
  const decoded = jwt.verify(token, getJwtSecret());
  if (
    typeof decoded !== "object" ||
    decoded === null ||
    typeof decoded.orgId !== "string" ||
    (decoded.role !== "org" && decoded.role !== "admin")
  ) {
    throw new AppError("Invalid authentication token", 401);
  }
  return {
    orgId: decoded.orgId,
    role: decoded.role,
  };
}

function getBaseAuthCookieOptions(): CookieOptions {
  const sameSite = env.AUTH_COOKIE_SAME_SITE;
  return {
    httpOnly: true,
    sameSite,
    secure: sameSite === "none" ? true : env.NODE_ENV === "production",
    path: "/",
  };
}

export function getAuthCookieOptions(): CookieOptions {
  return {
    ...getBaseAuthCookieOptions(),
    maxAge: 7 * 24 * 60 * 60 * 1000,
  };
}

export function getClearAuthCookieOptions(): CookieOptions {
  return getBaseAuthCookieOptions();
}

export function extractRequestAuthToken(
  req: Pick<Request, "cookies" | "headers">
): string | null {
  const cookieToken = req.cookies?.[AUTH_COOKIE_NAME];
  if (typeof cookieToken === "string" && cookieToken.trim()) {
    return cookieToken.trim();
  }

  const authHeader = req.headers.authorization;
  if (typeof authHeader === "string") {
    const bearerMatch = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
    if (bearerMatch?.[1]?.trim()) {
      return bearerMatch[1].trim();
    }
  }

  return null;
}
