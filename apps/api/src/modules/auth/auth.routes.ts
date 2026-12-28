import { Router, type RequestHandler, type Router as RouterType } from "express";
import {
  createLoginController,
  createRefreshController,
} from "./auth.controller.js";
import { loginRateLimiter } from "./auth.rate-limit.js";
import type { AuthServiceDependencies } from "./auth.service.js";

export function createAuthRouter(options?: {
  rateLimiter?: RequestHandler;
  deps?: AuthServiceDependencies;
}): RouterType {
  const router: RouterType = Router();
  const limiter = options?.rateLimiter ?? loginRateLimiter;
  const loginCtrl = createLoginController(options?.deps);
  const refreshCtrl = createRefreshController(options?.deps);

  router.post("/login", limiter, loginCtrl);
  router.post("/refresh", limiter, refreshCtrl);

  return router;
}

export const authRouter: RouterType = createAuthRouter();
