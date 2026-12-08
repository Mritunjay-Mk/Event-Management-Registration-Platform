import type { NextFunction, Request, Response } from "express";
import { AppError } from "./errorHandler.js";

export function requireAdmin(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  if (!req.org) {
    next(new AppError("Authentication required", 401));
    return;
  }

  if (req.org.role !== "admin") {
    next(new AppError("Admin access required", 403));
    return;
  }

  next();
}
