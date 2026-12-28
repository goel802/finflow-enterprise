import type { Request, RequestHandler } from "express";
import { env } from "../../config/env.js";
import { loginSchema } from "./auth.schemas.js";
import {
  AuthenticationError,
  getCurrentAuthenticatedUser,
  loginWithCredentials,
  refreshAuthSession,
  type AuthServiceDependencies,
  type SessionMetadata,
} from "./auth.service.js";
import { buildRefreshCookieOptions } from "./token.service.js";

function extractSessionMetadata(req: Request): SessionMetadata {
  const userAgentHeader = req.get("user-agent");
  return {
    userAgent: userAgentHeader ? userAgentHeader.slice(0, 512) : null,
    ipAddress: req.ip ? req.ip.slice(0, 45) : null,
  };
}

export function createLoginController(
  deps?: AuthServiceDependencies,
): RequestHandler {
  return async (req, res, next) => {
    try {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          message: "Invalid login request",
          errors: parsed.error.flatten().fieldErrors,
        });
        return;
      }

      const result = await loginWithCredentials(
        parsed.data,
        extractSessionMetadata(req),
        deps,
      );

      res.cookie(
        env.COOKIE_NAME,
        result.refreshToken,
        buildRefreshCookieOptions(),
      );

      res.status(200).json({
        success: true,
        message: "Login credentials verified successfully",
        data: {
          accessToken: result.accessToken,
          user: result.user,
        },
      });
    } catch (error) {
      if (error instanceof AuthenticationError) {
        res.status(401).json({
          success: false,
          message: error.message,
        });
        return;
      }
      next(error);
    }
  };
}

export function createRefreshController(
  deps?: AuthServiceDependencies,
): RequestHandler {
  return async (req, res, next) => {
    try {
      const cookies = req.cookies as Record<string, unknown> | undefined;
      const rawToken =
        typeof cookies?.[env.COOKIE_NAME] === "string"
          ? (cookies[env.COOKIE_NAME] as string)
          : undefined;

      const result = await refreshAuthSession(
        rawToken,
        extractSessionMetadata(req),
        {
          ...deps,
          onSecurityEvent: (ev) => {
            req.log?.warn(ev, "Security event: refresh token reuse detected");
            deps?.onSecurityEvent?.(ev);
          },
        },
      );

      res.cookie(
        env.COOKIE_NAME,
        result.refreshToken,
        buildRefreshCookieOptions(),
      );

      res.status(200).json({
        success: true,
        message: "Session refreshed successfully",
        data: {
          accessToken: result.accessToken,
          user: result.user,
        },
      });
    } catch (error) {
      if (error instanceof AuthenticationError) {
        res.status(401).json({
          success: false,
          message: error.message,
        });
        return;
      }
      next(error);
    }
  };
}

export function createMeController(
  deps?: AuthServiceDependencies,
): RequestHandler {
  return async (req, res, next) => {
    try {
      const userId = req.auth?.userId;
      if (!userId) {
        res.status(401).json({
          success: false,
          message: "Authentication required",
        });
        return;
      }

      const user = await getCurrentAuthenticatedUser(
        userId,
        deps?.userRepository,
      );

      res.status(200).json({
        success: true,
        message: "Authenticated user retrieved successfully",
        data: {
          user,
        },
      });
    } catch (error) {
      if (error instanceof AuthenticationError) {
        res.status(401).json({
          success: false,
          message: error.message,
        });
        return;
      }
      next(error);
    }
  };
}

export const loginController: RequestHandler = createLoginController();
export const refreshController: RequestHandler = createRefreshController();
export const meController: RequestHandler = createMeController();
