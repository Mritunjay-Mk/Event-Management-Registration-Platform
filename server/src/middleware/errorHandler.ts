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
    error: "Route not found",
  });
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response<ApiResponse>,
  _next: NextFunction
): void {
  if (res.headersSent) {
    _next(err);
    return;
  }

  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      error: err.message,
      ...(err.details !== undefined ? { details: err.details } : {}),
    });
    return;
  }

  if (err instanceof multer.MulterError) {
    const messages: Record<string, string> = {
      LIMIT_FILE_SIZE: "Image size must not exceed 2MB",
      LIMIT_FILE_COUNT: "Only one image can be uploaded at a time",
      LIMIT_UNEXPECTED_FILE: "Unexpected upload field",
    };
    res.status(400).json({
      success: false,
      error: messages[err.code] ?? "Image upload could not be processed",
    });
    return;
  }

  if (typeof err === "object" && err !== null && "status" in err) {
    const statusCode = Number((err as { status?: unknown }).status);
    if (statusCode === 413) {
      res.status(413).json({ success: false, error: "Request payload is too large" });
      return;
    }
    if (statusCode === 415) {
      res.status(415).json({ success: false, error: "Unsupported request content encoding" });
      return;
    }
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

  if (typeof err === "object" && err !== null && "code" in err && (err as { code?: unknown }).code === 11000) {
    res.status(409).json({ success: false, error: "A record with these details already exists" });
    return;
  }

  if (typeof err === "object" && err !== null && "name" in err) {
    const errorName = (err as { name?: unknown }).name;
    if (errorName === "ValidationError") {
      res.status(400).json({ success: false, error: "Submitted data is invalid" });
      return;
    }
    if (errorName === "CastError") {
      res.status(400).json({ success: false, error: "Invalid identifier or value" });
      return;
    }
  }

  console.error("[error] Unhandled application error", err instanceof Error ? err.name : "UnknownError");
  res.status(500).json({
    success: false,
    error: "Internal server error",
  });
}
