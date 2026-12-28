import { Router, type RequestHandler, type Router as RouterType } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import {
  createChangePasswordController,
  createForgotPasswordController,
  createListSessionsController,
  createLoginController,
  createLogoutController,
  createMeController,
  createRefreshController,
  createResetPasswordController,
  createRevokeSessionController,
} from "./auth.controller.js";
import { loginRateLimiter } from "./auth.rate-limit.js";
import type { AuthServiceDependencies } from "./auth.service.js";

export function createAuthRouter(options?: {
  rateLimiter?: RequestHandler;
  authenticateMiddleware?: RequestHandler;
  deps?: AuthServiceDependencies;
}): RouterType {
  const router: RouterType = Router();
  const limiter = options?.rateLimiter ?? loginRateLimiter;
  const authMiddleware = options?.authenticateMiddleware ?? authenticate;

  router.post("/login", limiter, createLoginController(options?.deps));
  router.post("/refresh", limiter, createRefreshController(options?.deps));
  router.post("/logout", createLogoutController(options?.deps));
  router.get("/me", authMiddleware, createMeController(options?.deps));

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
    limiter,
    createForgotPasswordController(options?.deps),
  );
  router.post(
    "/reset-password",
    limiter,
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
