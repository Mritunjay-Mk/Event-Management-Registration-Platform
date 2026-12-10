import type { NextFunction, Request, Response } from "express";
import { Organization } from "../models/Organization.js";
import { AUTH_COOKIE_NAME, verifyAuthToken } from "../utils/jwt.js";

/** Identifies a signed-in organization when present; public event discovery remains available to guests. */
export async function optionalOrgAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const token = req.cookies?.[AUTH_COOKIE_NAME];
    if (typeof token === "string" && token) {
      const payload = verifyAuthToken(token);
      const org = await Organization.findById(payload.orgId).select("-passwordHash");
      if (org?.isActive) req.org = org;
    }
  } catch {
    // Invalid or expired cookies are treated as a guest session. Protected tools still require req.org.
  }
  next();
}
