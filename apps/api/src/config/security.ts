import type { CorsOptions } from "cors";
import type { HelmetOptions } from "helmet";

export function buildCorsOptions(trustedOrigin: string): CorsOptions {
  if (!trustedOrigin || trustedOrigin.includes("*")) {
    throw new Error(
      "CORS origin must be an explicit trusted origin and cannot contain '*'",
    );
  }

  return {
    origin(requestOrigin, callback) {
      if (!requestOrigin || requestOrigin === trustedOrigin) {
        callback(null, true);
        return;
      }
      const err = new Error("CORS origin not allowed");
      Object.assign(err, { statusCode: 403 });
      callback(err);
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-CSRF-Token",
      "X-Request-Id",
      "X-Organization-Id",
    ],
  };
}

export function buildHelmetOptions(nodeEnv: string): HelmetOptions {
  return {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'none'"],
        frameAncestors: ["'none'"],
        baseUri: ["'none'"],
      },
    },
    frameguard: { action: "deny" },
    referrerPolicy: { policy: "no-referrer" },
    noSniff: true,
    hsts:
      nodeEnv === "production"
        ? {
            maxAge: 31_536_000,
            includeSubDomains: true,
          }
        : false,
  };
}
