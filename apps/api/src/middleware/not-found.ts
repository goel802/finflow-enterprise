import type { RequestHandler } from "express";

export const notFoundHandler: RequestHandler = (
    req,
    _res,
    next
) => {
    const error = new Error(
        `Route not found: ${req.method} ${req.originalUrl}`
    );

    Object.assign(error, { statusCode: 404 });

    next(error);
};