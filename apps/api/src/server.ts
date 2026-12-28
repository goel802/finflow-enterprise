import { app } from "./app.js";
import { env } from "./config/env.js";
import { disconnectDatabase } from "./infrastructure/database/prisma.js";
import { disconnectRedis } from "./infrastructure/redis/redis.js";

const server = app.listen(env.PORT, () => {
    console.log(
        `FinFlow API running on http://localhost:${env.PORT}`
    );

    console.log(
        `Environment: ${env.NODE_ENV}`
    );
});

const shutdown = (signal: string) => {
    console.log(`${signal} received. Shutting down...`);

    server.close(() => {
        console.log("HTTP server closed.");
        void Promise.allSettled([disconnectDatabase(), disconnectRedis()])
            .finally(() => {
                process.exit(0);
            });
    });

    setTimeout(() => {
        console.error("Graceful shutdown timed out.");
        process.exit(1);
    }, 10_000).unref();
};

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));