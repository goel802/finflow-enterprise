import type { RequestHandler } from "express";
import {
  verifyAccessToken,
  type JwtConfig,
} from "../modules/auth/token.service.js";

/**
 * Creates a reusable JWT Bearer authentication middleware.
 * Validates signature, expiry, issuer, audience, and required subject/jti claims.
 * Attaches verified identity to `req.auth` without logging raw tokens.
 */
export function createAuthenticateMiddleware(
  jwtConfig?: Partial<JwtConfig>,
): RequestHandler {
  return async (req, res, next) => {
    const authHeader = req.get("authorization");
    if (!authHeader) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
      return;
    }

    const parts = authHeader.trim().split(/\s+/);
    if (parts.length !== 2 || parts[0] !== "Bearer" || !parts[1]) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
      return;
    }

    try {
      const claims = await verifyAccessToken(parts[1], jwtConfig);
      req.auth = {
        userId: claims.sub,
        tokenId: claims.jti,
        issuedAt: claims.iat,
        expiresAt: claims.exp,
      };
      next();
    } catch {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }
  };
}

export const authenticate: RequestHandler = createAuthenticateMiddleware();
