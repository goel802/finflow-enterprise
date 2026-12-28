import type { RequestHandler } from "express";
import { rateLimit, type Store } from "express-rate-limit";
import { RedisStore, type SendCommandFn } from "rate-limit-redis";
import { env } from "../../config/env.js";
import {
  ensureRedisConnected,
  getRedisClient,
} from "../../infrastructure/redis/redis.js";

export interface RateLimiterOptions {
  prefix: string;
  windowMs: number;
  max: number;
  message?: string;
  failurePolicy?: "fail_closed" | "memory_fallback";
  redisReadyCheck?: () => Promise<boolean>;
  store?: Store;
}

/**
 * Creates a rate-limiting middleware backed by RedisStore when REDIS_URL is configured.
 * Initializes RedisStore lazily after Redis is ready to avoid import-time ClientClosedError.
 * Follows an explicit failure policy when Redis is unavailable:
 * - "fail_closed" (default): returns HTTP 503 instead of silently degrading distributed protection.
 * - "memory_fallback": explicitly falls back to express-rate-limit's in-memory store.
 */
export function createEndpointRateLimiter(
  options: RateLimiterOptions,
): RequestHandler {
  const failurePolicy = options.failurePolicy ?? env.RATE_LIMIT_FAILURE_POLICY;
  const checkRedis = options.redisReadyCheck ?? ensureRedisConnected;

  let cachedLimiter: RequestHandler | null =
    options.store || failurePolicy === "memory_fallback"
      ? buildLimiter(false)
      : null;

  function buildLimiter(useRedisStore: boolean): RequestHandler {
    let store: Store | undefined = options.store;
    if (!store && useRedisStore && env.REDIS_URL) {
      const client = getRedisClient();
      if (client && client.isReady) {
        store = new RedisStore({
          prefix: `finflow:rl:${options.prefix}:`,
          sendCommand: ((...args: string[]) =>
            client.sendCommand(args)) as SendCommandFn,
        });
      }
    }

    return rateLimit({
      windowMs: options.windowMs,
      max: options.max,
      standardHeaders: "draft-8",
      legacyHeaders: false,
      validate: useRedisStore ? { creationStack: false } : undefined,
      ...(store ? { store } : {}),
      handler: (_req, res) => {
        res.setHeader(
          "Retry-After",
          String(Math.ceil(options.windowMs / 1000)),
        );
        res.status(429).json({
          success: false,
          message:
            options.message ??
            "Too many requests. Please try again later.",
        });
      },
    });
  }

  return async (req, res, next) => {
    if (options.store || failurePolicy === "memory_fallback") {
      cachedLimiter!(req, res, next);
      return;
    }

    const ready = await checkRedis();
    if (!ready) {
      res.status(503).json({
        success: false,
        message: "Rate limiting service unavailable",
      });
      return;
    }

    if (!cachedLimiter) {
      cachedLimiter = buildLimiter(true);
    }
    cachedLimiter(req, res, next);
  };
}

export function createLoginRateLimiter(options?: {
  windowMs?: number;
  max?: number;
}): RequestHandler {
  return createEndpointRateLimiter({
    prefix: "test-login",
    windowMs: options?.windowMs ?? 15 * 60 * 1000,
    max: options?.max ?? env.RATE_LIMIT_LOGIN_MAX,
    failurePolicy: "memory_fallback",
    message: "Too many login attempts. Please try again later.",
  });
}

export const registerRateLimiter: RequestHandler = createEndpointRateLimiter({
  prefix: "register",
  windowMs: 15 * 60 * 1000,
  max: env.RATE_LIMIT_LOGIN_MAX,
  message: "Too many registration attempts. Please try again later.",
});

export const loginRateLimiter: RequestHandler = createEndpointRateLimiter({
  prefix: "login",
  windowMs: 15 * 60 * 1000,
  max: env.RATE_LIMIT_LOGIN_MAX,
  message: "Too many login attempts. Please try again later.",
});

export const forgotPasswordRateLimiter: RequestHandler =
  createEndpointRateLimiter({
    prefix: "forgot-password",
    windowMs: 15 * 60 * 1000,
    max: env.RATE_LIMIT_FORGOT_PASSWORD_MAX,
    message: "Too many password reset requests. Please try again later.",
  });

export const resetPasswordRateLimiter: RequestHandler =
  createEndpointRateLimiter({
    prefix: "reset-password",
    windowMs: 15 * 60 * 1000,
    max: env.RATE_LIMIT_RESET_PASSWORD_MAX,
    message: "Too many password reset attempts. Please try again later.",
  });

export const refreshRateLimiter: RequestHandler = createEndpointRateLimiter({
  prefix: "refresh",
  windowMs: 60 * 1000,
  max: env.RATE_LIMIT_REFRESH_MAX,
  message: "Too many session refresh requests. Please try again shortly.",
});

export const generalApiRateLimiter: RequestHandler = createEndpointRateLimiter({
  prefix: "general",
  windowMs: 15 * 60 * 1000,
  max: env.RATE_LIMIT_GENERAL_MAX,
  message: "Too many API requests. Please slow down.",
});

export const invitationResendRateLimiter: RequestHandler =
  createEndpointRateLimiter({
    prefix: "invitation-resend",
    windowMs: 15 * 60 * 1000,
    max: 5,
    message: "Too many invitation resend attempts. Please try again later.",
  });

export const invitationAcceptRateLimiter: RequestHandler =
  createEndpointRateLimiter({
    prefix: "invitation-accept",
    windowMs: 15 * 60 * 1000,
    max: 10,
    message: "Too many invitation acceptance attempts. Please try again later.",
  });
