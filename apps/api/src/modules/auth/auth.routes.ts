import { Router, type RequestHandler, type Router as RouterType } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import {
  createLoginController,
  createMeController,
  createRefreshController,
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
  const loginCtrl = createLoginController(options?.deps);
  const refreshCtrl = createRefreshController(options?.deps);
  const meCtrl = createMeController(options?.deps);

  router.post("/login", limiter, loginCtrl);
  router.post("/refresh", limiter, refreshCtrl);
  router.get("/me", authMiddleware, meCtrl);

  return router;
}

export const authRouter: RouterType = createAuthRouter();
