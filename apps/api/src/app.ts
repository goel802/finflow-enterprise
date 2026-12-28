import express, { type Express } from "express";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";
import { pinoHttp } from "pino-http";

import { env } from "./config/env.js";

import { healthRouter } from "./modules/health/health.routes.js";

import { notFoundHandler } from "./middleware/not-found.js";
import { errorHandler } from "./middleware/error-handler.js";

export const app: Express = express();

// Security headers
app.use(helmet());

// CORS configuration
app.use(
    cors({
        origin: env.CLIENT_URL,
        credentials: true,
    })
);

// Request logging
app.use(pinoHttp());

// Response compression
app.use(compression());

// Body parsing
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));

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

// Handle unknown routes
app.use(notFoundHandler);

// Centralized error handling
app.use(errorHandler);