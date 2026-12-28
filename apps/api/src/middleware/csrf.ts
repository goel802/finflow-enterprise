import { randomBytes, timingSafeEqual } from "node:crypto";
import type { CookieOptions, Request, RequestHandler } from "express";
import { env } from "../config/env.js";

export interface CsrfOptions {
  trustedOrigin?: string;
  csrfCookieName?: string;
}

export function generateCsrfToken(): string {
  return randomBytes(32).toString("base64url");
}

export function buildCsrfCookieOptions(): CookieOptions {
  return {
    httpOnly: false, // Must be readable by the trusted frontend to send via X-CSRF-Token
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    path: "/",
    maxAge: env.REFRESH_TOKEN_EXPIRES_IN_DAYS * 24 * 60 * 60 * 1000,
  };
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    return false;
  }
  return timingSafeEqual(bufA, bufB);
}

function extractRequestOrigin(req: Request): string | null {
  const origin = req.get("origin");
  if (origin) return origin;
  const referer = req.get("referer");
  if (!referer) return null;
  try {
    return new URL(referer).origin;
  } catch {
    return null;
  }
}

/**
 * Enforces Origin validation + Double-Submit CSRF token verification
 * for cookie-authenticated endpoints (e.g., /refresh, /logout).
 * Endpoints authenticated exclusively via Authorization Bearer tokens are exempt.
 */
export function createCsrfProtection(options?: CsrfOptions): RequestHandler {
  const trustedOrigin = options?.trustedOrigin ?? env.CLIENT_URL;
  const csrfCookieName = options?.csrfCookieName ?? env.CSRF_COOKIE_NAME;

  return (req, res, next) => {
    const authHeader = req.get("authorization");
    if (authHeader?.startsWith("Bearer ")) {
      next();
      return;
    }

    const requestOrigin = extractRequestOrigin(req);
    if (requestOrigin && requestOrigin !== trustedOrigin) {
      res.status(403).json({
        success: false,
        message: "Invalid request origin",
      });
      return;
    }

    const cookies = req.cookies as Record<string, unknown> | undefined;
    const cookieToken =
      typeof cookies?.[csrfCookieName] === "string"
        ? (cookies[csrfCookieName] as string)
        : "";
    const headerToken = req.get("x-csrf-token") ?? "";

    if (
      !cookieToken ||
      !headerToken ||
      !safeEqual(cookieToken, headerToken)
    ) {
      res.status(403).json({
        success: false,
        message: "Invalid or missing CSRF token",
      });
      return;
    }

    next();
  };
}

export const csrfProtection: RequestHandler = createCsrfProtection();
