import { rateLimit } from "express-rate-limit";

export interface LoginRateLimitOptions {
  windowMs?: number;
  max?: number;
}

export function createLoginRateLimiter(options?: LoginRateLimitOptions) {
  return rateLimit({
    windowMs: options?.windowMs ?? 15 * 60 * 1000,
    max: options?.max ?? 10,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
      success: false,
      message: "Too many login attempts. Please try again later.",
    },
  });
}

export const loginRateLimiter = createLoginRateLimiter();
