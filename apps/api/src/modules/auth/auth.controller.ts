import type { Request, RequestHandler } from "express";
import { env } from "../../config/env.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from "./auth.schemas.js";
import {
  AuthValidationError,
  AuthenticationError,
  EmailAlreadyExistsError,
  SessionNotFoundError,
  changeUserPassword,
  getCurrentAuthenticatedUser,
  listUserSessions,
  loginWithCredentials,
  logoutSession,
  refreshAuthSession,
  registerWithCredentials,
  requestPasswordReset,
  resetPasswordWithToken,
  revokeUserSession,
  type AuthServiceDependencies,
  type SessionMetadata,
} from "./auth.service.js";
import {
  defaultSecurityAuditLogger,
  type SecurityAuditEventType,
} from "./security-audit.service.js";
import {
  buildCsrfCookieOptions,
  generateCsrfToken,
} from "../../middleware/csrf.js";
import {
  buildClearRefreshCookieOptions,
  buildRefreshCookieOptions,
} from "./token.service.js";

function extractSessionMetadata(req: Request): SessionMetadata {
  const userAgentHeader = req.get("user-agent");
  return {
    userAgent: userAgentHeader ? userAgentHeader.slice(0, 512) : null,
    ipAddress: req.ip ? req.ip.slice(0, 45) : null,
  };
}

function auditAuthEvent(
  req: Request,
  deps: AuthServiceDependencies | undefined,
  eventType: SecurityAuditEventType,
  userId: string | null,
  outcome: "success" | "failure" | "warning",
) {
  const logger = deps?.auditLogger ?? defaultSecurityAuditLogger;
  const meta = extractSessionMetadata(req);
  const reqIdHeader = req.get("x-request-id");
  const requestId =
    typeof req.id === "string"
      ? req.id
      : typeof req.id === "number"
        ? String(req.id)
        : reqIdHeader ?? null;

  logger.record({
    eventType,
    userId,
    requestId,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    outcome,
  });
}

export function createLogoutAllController(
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

      const result = await prisma.authSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      res.clearCookie(env.COOKIE_NAME, buildClearRefreshCookieOptions());
      auditAuthEvent(req, deps, "LOGOUT", userId, "success");

      res.status(200).json({
        success: true,
        message: "All active sessions revoked",
        data: { revokedSessions: result.count },
      });
    } catch (error) {
      next(error);
    }
  };
}

export function createCsrfController(): RequestHandler {
  return (_req, res) => {
    const csrfToken = generateCsrfToken();
    res.cookie(env.CSRF_COOKIE_NAME, csrfToken, buildCsrfCookieOptions());
    res.status(200).json({
      success: true,
      data: {
        csrfToken,
      },
    });
  };
}

function readRefreshCookie(req: Request): string | undefined {
  const cookies = req.cookies as Record<string, unknown> | undefined;
  return typeof cookies?.[env.COOKIE_NAME] === "string"
    ? (cookies[env.COOKIE_NAME] as string)
    : undefined;
}

export function createRegisterController(
  deps?: AuthServiceDependencies,
): RequestHandler {
  return async (req, res, next) => {
    try {
      const parsed = registerSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          message: "Invalid registration request",
          errors: parsed.error.flatten().fieldErrors,
        });
        return;
      }

      const result = await registerWithCredentials(
        parsed.data,
        extractSessionMetadata(req),
        deps,
      );

      res.cookie(
        env.COOKIE_NAME,
        result.refreshToken,
        buildRefreshCookieOptions(),
      );
      res.cookie(
        env.CSRF_COOKIE_NAME,
        generateCsrfToken(),
        buildCsrfCookieOptions(),
      );
      auditAuthEvent(req, deps, "REGISTER_SUCCESS", result.user.id, "success");

      res.status(201).json({
        success: true,
        message: "Account registered successfully",
        data: {
          accessToken: result.accessToken,
          user: result.user,
        },
      });
    } catch (error) {
      if (error instanceof EmailAlreadyExistsError) {
        auditAuthEvent(req, deps, "REGISTER_FAILURE", null, "failure");
        res.status(409).json({
          success: false,
          message: error.message,
        });
        return;
      }
      next(error);
    }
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
      res.cookie(
        env.CSRF_COOKIE_NAME,
        generateCsrfToken(),
        buildCsrfCookieOptions(),
      );
      auditAuthEvent(req, deps, "LOGIN_SUCCESS", result.user.id, "success");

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
        auditAuthEvent(req, deps, "LOGIN_FAILURE", null, "failure");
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
      const rawToken = readRefreshCookie(req);

      const result = await refreshAuthSession(
        rawToken,
        extractSessionMetadata(req),
        {
          ...deps,
          onSecurityEvent: (ev) => {
            auditAuthEvent(
              req,
              deps,
              "REFRESH_TOKEN_REUSE_DETECTED",
              ev.userId,
              "warning",
            );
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

export function createLogoutController(
  deps?: AuthServiceDependencies,
): RequestHandler {
  return async (req, res, next) => {
    try {
      const rawToken = readRefreshCookie(req);
      await logoutSession(rawToken, deps);
      res.clearCookie(env.COOKIE_NAME, buildClearRefreshCookieOptions());
      auditAuthEvent(req, deps, "LOGOUT", req.auth?.userId ?? null, "success");

      res.status(200).json({
        success: true,
        message: "Logged out successfully",
      });
    } catch (error) {
      next(error);
    }
  };
}

export function createListSessionsController(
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

      const sessions = await listUserSessions(
        userId,
        readRefreshCookie(req),
        deps,
      );

      res.status(200).json({
        success: true,
        message: "Sessions retrieved successfully",
        data: {
          sessions,
        },
      });
    } catch (error) {
      next(error);
    }
  };
}

export function createRevokeSessionController(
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

      const sessionId =
        typeof req.params.id === "string" ? req.params.id.trim() : "";
      if (!sessionId) {
        res.status(400).json({
          success: false,
          message: "Session ID is required",
        });
        return;
      }

      const { isCurrentSession } = await revokeUserSession(
        userId,
        sessionId,
        readRefreshCookie(req),
        deps,
      );

      if (isCurrentSession) {
        res.clearCookie(env.COOKIE_NAME, buildClearRefreshCookieOptions());
      }
      auditAuthEvent(req, deps, "SESSION_REVOKED", userId, "success");

      res.status(200).json({
        success: true,
        message: "Session revoked successfully",
      });
    } catch (error) {
      if (error instanceof SessionNotFoundError) {
        res.status(404).json({
          success: false,
          message: error.message,
        });
        return;
      }
      next(error);
    }
  };
}

export function createForgotPasswordController(
  deps?: AuthServiceDependencies,
): RequestHandler {
  return async (req, res, next) => {
    try {
      const parsed = forgotPasswordSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          message: "Invalid password reset request",
          errors: parsed.error.flatten().fieldErrors,
        });
        return;
      }

      await requestPasswordReset(parsed.data, deps);
      auditAuthEvent(req, deps, "PASSWORD_RESET_REQUESTED", null, "success");

      res.status(200).json({
        success: true,
        message:
          "If an eligible account exists for that email, password reset instructions have been queued.",
      });
    } catch (error) {
      next(error);
    }
  };
}

export function createResetPasswordController(
  deps?: AuthServiceDependencies,
): RequestHandler {
  return async (req, res, next) => {
    try {
      const parsed = resetPasswordSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          message: "Invalid password reset request",
          errors: parsed.error.flatten().fieldErrors,
        });
        return;
      }

      await resetPasswordWithToken(parsed.data, deps);
      res.clearCookie(env.COOKIE_NAME, buildClearRefreshCookieOptions());
      auditAuthEvent(req, deps, "PASSWORD_RESET_COMPLETED", null, "success");

      res.status(200).json({
        success: true,
        message: "Password has been reset successfully",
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

export function createChangePasswordController(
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

      const parsed = changePasswordSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          message: "Invalid password change request",
          errors: parsed.error.flatten().fieldErrors,
        });
        return;
      }

      await changeUserPassword(userId, parsed.data, deps);
      res.clearCookie(env.COOKIE_NAME, buildClearRefreshCookieOptions());
      auditAuthEvent(req, deps, "PASSWORD_CHANGE", userId, "success");

      res.status(200).json({
        success: true,
        message: "Password changed successfully. Please sign in again.",
      });
    } catch (error) {
      if (error instanceof AuthValidationError) {
        res.status(400).json({
          success: false,
          message: error.message,
        });
        return;
      }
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

export const registerController: RequestHandler = createRegisterController();
export const loginController: RequestHandler = createLoginController();
export const refreshController: RequestHandler = createRefreshController();
export const meController: RequestHandler = createMeController();
export const logoutController: RequestHandler = createLogoutController();
export const listSessionsController: RequestHandler =
  createListSessionsController();
export const revokeSessionController: RequestHandler =
  createRevokeSessionController();
export const forgotPasswordController: RequestHandler =
  createForgotPasswordController();
export const resetPasswordController: RequestHandler =
  createResetPasswordController();
export const changePasswordController: RequestHandler =
  createChangePasswordController();
