import { createClient, type RedisClientType } from "redis";
import { env } from "../../config/env.js";

const globalForRedis = globalThis as unknown as {
  redisClient?: RedisClientType;
  redisConnectPromise?: Promise<void>;
};

export function getRedisClient(): RedisClientType | null {
  if (!env.REDIS_URL) {
    return null;
  }

  if (!globalForRedis.redisClient) {
    const client = createClient({
      url: env.REDIS_URL,
      socket: {
        reconnectStrategy: (retries) => Math.min(retries * 100, 3000),
      },
    }) as RedisClientType;

    client.on("error", (err: Error) => {
      console.error("Redis client error:", err.message);
    });

    globalForRedis.redisClient = client;
  }

  return globalForRedis.redisClient;
}

export async function ensureRedisConnected(): Promise<boolean> {
  const client = getRedisClient();
  if (!client) return false;
  if (client.isReady) return true;

  if (!globalForRedis.redisConnectPromise) {
    globalForRedis.redisConnectPromise = client
      .connect()
      .then(() => undefined)
      .catch(() => undefined)
      .finally(() => {
        globalForRedis.redisConnectPromise = undefined;
      });
  }

  await globalForRedis.redisConnectPromise;
  return client.isReady;
}

export async function disconnectRedis(): Promise<void> {
  const client = globalForRedis.redisClient;
  if (client && client.isOpen) {
    await client.quit();
  }
}
