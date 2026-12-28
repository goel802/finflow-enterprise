import { Router, type RequestHandler, type Router as RouterType } from "express";
import { checkDatabaseHealth } from "../../infrastructure/database/prisma.js";

export const healthRouter: RouterType = Router();

healthRouter.get("/", (_req, res) => {
    res.status(200).json({
        success: true,
        message: "FinFlow API is running",
        data: {
            service: "finflow-api",
            status: "healthy",
            timestamp: new Date().toISOString(),
            uptime: process.uptime(),
        },
    });
});

const handleDatabaseReadiness: RequestHandler = async (req, res) => {
    try {
        await checkDatabaseHealth();
        res.status(200).json({
            success: true,
            message: "Database connection successful",
        });
    } catch (error) {
        req.log?.error({ err: error }, "Database health check failed");
        res.status(503).json({
            success: false,
            message: "Database connection failed",
        });
    }
};

healthRouter.get("/db", handleDatabaseReadiness);
healthRouter.get("/ready", handleDatabaseReadiness);
