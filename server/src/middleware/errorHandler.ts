import type { NextFunction, Request, Response } from "express";
import multer from "multer";
import { ZodError } from "zod";
import type { ApiResponse } from "@ems/shared";

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly details?: unknown;

  constructor(message: string, statusCode = 500, details?: unknown) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.details = details;
  }
}

export function notFoundHandler(req: Request, res: Response<ApiResponse>): void {
  res.status(404).json({
    success: false,
    error: `Route ${req.method} ${req.originalUrl} not found`,
  });
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response<ApiResponse>,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      error: err.message,
      ...(err.details !== undefined ? { details: err.details } : {}),
    });
    return;
  }

  if (err instanceof multer.MulterError) {
    const message =
      err.code === "LIMIT_FILE_SIZE"
        ? "Image size must not exceed 2MB"
        : err.message;
    res.status(400).json({
      success: false,
      error: message,
    });
    return;
  }

  if (
    err instanceof ZodError ||
    (typeof err === "object" &&
      err !== null &&
      "issues" in err &&
      Array.isArray((err as { issues?: unknown }).issues) &&
      typeof (err as { flatten?: unknown }).flatten === "function")
  ) {
    const zodErr = err as ZodError;
    res.status(400).json({
      success: false,
      error: zodErr.issues[0]?.message || "Validation failed",
      details: zodErr.flatten().fieldErrors,
    });
    return;
  }

  if (err instanceof SyntaxError && "body" in err) {
    res.status(400).json({
      success: false,
      error: "Invalid JSON payload",
    });
    return;
  }

  console.error("[error]", err);
  res.status(500).json({
    success: false,
    error: "Internal server error",
  });
}
