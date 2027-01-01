import { Router, type RequestHandler, type Router as RouterType } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { csrfProtection } from "../../middleware/csrf.js";
import {
  createChangePasswordController,
  createCsrfController,
  createForgotPasswordController,
  createListSessionsController,
  createLoginController,
  createLogoutAllController,
  createLogoutController,
  createMeController,
  createRefreshController,
  createRegisterController,
  createResetPasswordController,
  createRevokeSessionController,
} from "./auth.controller.js";
import {
  forgotPasswordRateLimiter,
  loginRateLimiter,
  refreshRateLimiter,
  registerRateLimiter,
  resetPasswordRateLimiter,
} from "./auth.rate-limit.js";
import type { AuthServiceDependencies } from "./auth.service.js";

export function createAuthRouter(options?: {
  registerLimiter?: RequestHandler;
  rateLimiter?: RequestHandler;
  forgotPasswordLimiter?: RequestHandler;
  resetPasswordLimiter?: RequestHandler;
  refreshLimiter?: RequestHandler;
  authenticateMiddleware?: RequestHandler;
  csrfMiddleware?: RequestHandler;
  deps?: AuthServiceDependencies;
}): RouterType {
  const router: RouterType = Router();
  const registerLimiter = options?.registerLimiter ?? registerRateLimiter;
  const loginLimiter = options?.rateLimiter ?? loginRateLimiter;
  const forgotLimiter =
    options?.forgotPasswordLimiter ?? forgotPasswordRateLimiter;
  const resetLimiter =
    options?.resetPasswordLimiter ?? resetPasswordRateLimiter;
  const refreshLimiter = options?.refreshLimiter ?? refreshRateLimiter;
  const authMiddleware = options?.authenticateMiddleware ?? authenticate;
  const csrfMiddleware = options?.csrfMiddleware ?? csrfProtection;

  router.get("/csrf", createCsrfController());
  router.post(
    "/register",
    registerLimiter,
    createRegisterController(options?.deps),
  );
  router.post("/login", loginLimiter, createLoginController(options?.deps));
  router.post(
    "/refresh",
    refreshLimiter,
    csrfMiddleware,
    createRefreshController(options?.deps),
  );
  router.post("/logout", csrfMiddleware, createLogoutController(options?.deps));
  router.post(
    "/logout-all",
    authMiddleware,
    createLogoutAllController(options?.deps),
  );
  router.get("/user", authMiddleware, createMeController(options?.deps));

  router.get(
    "/sessions",
    authMiddleware,
    createListSessionsController(options?.deps),
  );
  router.delete(
    "/sessions/:id",
    authMiddleware,
    createRevokeSessionController(options?.deps),
  );

  router.post(
    "/forgot-password",
    forgotLimiter,
    createForgotPasswordController(options?.deps),
  );
  router.post(
    "/reset-password",
    resetLimiter,
    createResetPasswordController(options?.deps),
  );
  router.post(
    "/change-password",
    authMiddleware,
    createChangePasswordController(options?.deps),
  );

  return router;
}

export const authRouter: RouterType = createAuthRouter();
