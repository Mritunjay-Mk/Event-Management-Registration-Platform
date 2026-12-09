import rateLimit from "express-rate-limit";

function createRateLimiter(windowMs: number, max: number, message: string) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: message,
    },
  });
}

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

export const apiRateLimiter = createRateLimiter(
  FIFTEEN_MINUTES_MS,
  300,
  "Too many API requests. Please slow down and try again shortly."
);

export const authRateLimiter = createRateLimiter(
  FIFTEEN_MINUTES_MS,
  25,
  "Too many authentication attempts. Please try again in 15 minutes."
);

export const otpSendRateLimiter = createRateLimiter(
  FIFTEEN_MINUTES_MS,
  10,
  "Too many OTP requests. Please wait before requesting another verification code."
);

export const otpVerifyRateLimiter = createRateLimiter(
  FIFTEEN_MINUTES_MS,
  20,
  "Too many OTP verification attempts. Please try again in 15 minutes."
);

export const publicReadRateLimiter = createRateLimiter(
  FIFTEEN_MINUTES_MS,
  120,
  "Too many requests. Please try again shortly."
);

export const registerRateLimiter = createRateLimiter(
  FIFTEEN_MINUTES_MS,
  20,
  "Too many registration attempts. Please try again in 15 minutes."
);
