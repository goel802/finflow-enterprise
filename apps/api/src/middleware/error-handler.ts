import type {
    ErrorRequestHandler,
} from "express";

export const errorHandler: ErrorRequestHandler = (
    error,
    _req,
    res,
    _next
) => {
    const statusCode =
        typeof error.statusCode === "number"
            ? error.statusCode
            : 500;

    const message =
        statusCode >= 500
            ? "Internal server error"
            : error.message;

    res.status(statusCode).json({
        success: false,
        message,
        ...(process.env.NODE_ENV === "development" && {
            stack: error.stack,
        }),
    });
};