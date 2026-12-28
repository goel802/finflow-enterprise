import { randomBytes, randomUUID } from "node:crypto";
import type { CookieOptions } from "express";
import { jwtVerify, SignJWT } from "jose";
import { hashAuthToken } from "../../common/utils/auth-crypto.js";
import { env } from "../../config/env.js";

export interface JwtConfig {
  secret: string;
  expiresIn: string;
  issuer: string;
  audience: string;
}

export interface AccessTokenClaims {
  sub: string;
  jti: string;
  iat: number;
  exp: number;
  iss: string;
  aud: string;
}

function resolveJwtConfig(override?: Partial<JwtConfig>): JwtConfig {
  return {
    secret: override?.secret ?? env.JWT_ACCESS_SECRET,
    expiresIn: override?.expiresIn ?? env.JWT_ACCESS_EXPIRES_IN,
    issuer: override?.issuer ?? env.JWT_ISSUER,
    audience: override?.audience ?? env.JWT_AUDIENCE,
  };
}

/**
 * Signs a short-lived HS256 JWT access token containing only standard claims
 * (sub, jti, iat, exp, iss, aud). Never includes PII, passwords, or refresh tokens.
 */
export async function signAccessToken(
  userId: string,
  overrideConfig?: Partial<JwtConfig>,
): Promise<string> {
  const cfg = resolveJwtConfig(overrideConfig);
  const key = new TextEncoder().encode(cfg.secret);

  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setJti(randomUUID())
    .setIssuedAt()
    .setIssuer(cfg.issuer)
    .setAudience(cfg.audience)
    .setExpirationTime(cfg.expiresIn)
    .sign(key);
}

/**
 * Verifies a JWT access token, enforcing signature, issuer, audience, and expiry.
 */
export async function verifyAccessToken(
  token: string,
  overrideConfig?: Partial<JwtConfig>,
): Promise<AccessTokenClaims> {
  const cfg = resolveJwtConfig(overrideConfig);
  const key = new TextEncoder().encode(cfg.secret);

  const { payload } = await jwtVerify(token, key, {
    issuer: cfg.issuer,
    audience: cfg.audience,
    algorithms: ["HS256"],
  });

  if (
    typeof payload.sub !== "string" ||
    payload.sub.length === 0 ||
    typeof payload.jti !== "string" ||
    payload.jti.length === 0
  ) {
    throw new Error("Invalid access token claims.");
  }

  return {
    sub: payload.sub,
    jti: payload.jti,
    iat: payload.iat ?? 0,
    exp: payload.exp ?? 0,
    iss: typeof payload.iss === "string" ? payload.iss : cfg.issuer,
    aud: typeof payload.aud === "string" ? payload.aud : cfg.audience,
  };
}

/**
 * Generates a high-entropy opaque refresh token and its SHA-256 hash.
 * Only the hash is ever persisted in AuthSession.
 */
export function generateOpaqueRefreshToken(): {
  rawToken: string;
  tokenHash: string;
} {
  const rawToken = randomBytes(48).toString("base64url");
  const tokenHash = hashAuthToken(rawToken);
  return { rawToken, tokenHash };
}

export function computeRefreshTokenExpiry(
  days = env.REFRESH_TOKEN_EXPIRES_IN_DAYS,
): Date {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

export function buildRefreshCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    path: `${env.API_PREFIX}/auth`,
    maxAge: env.REFRESH_TOKEN_EXPIRES_IN_DAYS * 24 * 60 * 60 * 1000,
  };
}

export function buildClearRefreshCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    path: `${env.API_PREFIX}/auth`,
  };
}
