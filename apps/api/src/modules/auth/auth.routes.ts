import { Router, type RequestHandler, type Router as RouterType } from "express";
import { createLoginController } from "./auth.controller.js";
import { loginRateLimiter } from "./auth.rate-limit.js";
import type { AuthUserRepository } from "./auth.service.js";

export function createAuthRouter(options?: {
  rateLimiter?: RequestHandler;
  userRepository?: AuthUserRepository;
}): RouterType {
  const router: RouterType = Router();
  const limiter = options?.rateLimiter ?? loginRateLimiter;
  const controller = createLoginController(options?.userRepository);

  router.post("/login", limiter, controller);

  return router;
}

export const authRouter: RouterType = createAuthRouter();
