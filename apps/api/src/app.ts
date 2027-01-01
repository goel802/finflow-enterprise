import express, { type Express } from "express";
import compression from "compression";
import cookieParser from "cookie-parser";
import cors from "cors";
import helmet from "helmet";
import { pinoHttp } from "pino-http";

import { env } from "./config/env.js";
import { buildCorsOptions, buildHelmetOptions } from "./config/security.js";

import { auditLogsRouter } from "./modules/audit/audit.routes.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { commissionPlansRouter } from "./modules/commissions/commission-plans.routes.js";
import { commissionsRouter } from "./modules/commissions/commissions.routes.js";
import { customersRouter } from "./modules/customers/customers.routes.js";
import { healthRouter } from "./modules/health/health.routes.js";
import { invitationsRouter } from "./modules/invitations/invitations.routes.js";
import { invoicesRouter } from "./modules/invoices/invoices.routes.js";
import { organizationsRouter } from "./modules/organizations/organizations.routes.js";
import { partnersRouter } from "./modules/partners/partners.routes.js";
import { paymentsRouter, refundsRouter } from "./modules/payments/payments.routes.js";
import { payoutsRouter } from "./modules/payouts/payouts.routes.js";
import { reportsRouter } from "./modules/reports/reports.routes.js";
import { permissionsRouter, rolesRouter } from "./modules/rbac/rbac.routes.js";
import { usersRouter } from "./modules/users/users.routes.js";

import { notFoundHandler } from "./middleware/not-found.js";
import { errorHandler } from "./middleware/error-handler.js";

export const app: Express = express();

// Trust reverse proxy only when explicitly configured (e.g., 1 hop in production)
if (env.TRUST_PROXY > 0) {
    app.set("trust proxy", env.TRUST_PROXY);
}

// Hardened security headers
app.use(helmet(buildHelmetOptions(env.NODE_ENV)));

// Explicit trusted-origin CORS configuration
app.use(cors(buildCorsOptions(env.CLIENT_URL)));

// Request logging (redact sensitive headers; request bodies are not logged)
app.use(
    pinoHttp({
        redact: ["req.headers.authorization", "req.headers.cookie"],
    })
);

// Response compression
app.use(compression());

// Body & cookie parsing
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Root API information route
app.get("/", (_req, res) => {
    res.status(200).json({
        success: true,
        message: "FinFlow Enterprise API is running",
        version: "1.0.0",
        environment: env.NODE_ENV,
    });
});

// API routes
app.use("/api/health", healthRouter);
app.use(`${env.API_PREFIX}/health`, healthRouter);
app.use(`${env.API_PREFIX}/audit-logs`, auditLogsRouter);
app.use(`${env.API_PREFIX}/auth`, authRouter);
app.use(`${env.API_PREFIX}/commission-plans`, commissionPlansRouter);
app.use(`${env.API_PREFIX}/commissions`, commissionsRouter);
app.use(`${env.API_PREFIX}/customers`, customersRouter);
app.use(`${env.API_PREFIX}/invitations`, invitationsRouter);
app.use(`${env.API_PREFIX}/invoices`, invoicesRouter);
app.use(`${env.API_PREFIX}/organizations`, organizationsRouter);
app.use(`${env.API_PREFIX}/partners`, partnersRouter);
app.use(`${env.API_PREFIX}/payments`, paymentsRouter);
app.use(`${env.API_PREFIX}/refunds`, refundsRouter);
app.use(`${env.API_PREFIX}/payouts`, payoutsRouter);
app.use(`${env.API_PREFIX}/reports`, reportsRouter);
app.use(`${env.API_PREFIX}/permissions`, permissionsRouter);
app.use(`${env.API_PREFIX}/roles`, rolesRouter);
app.use(`${env.API_PREFIX}/users`, usersRouter);

// Handle unknown routes
app.use(notFoundHandler);

// Centralized error handling
app.use(errorHandler);
