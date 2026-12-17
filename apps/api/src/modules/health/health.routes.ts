import { Router, type Router as RouterType } from "express";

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