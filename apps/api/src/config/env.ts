import "dotenv/config";
import { z } from "zod";

const booleanStringSchema = z
    .union([z.boolean(), z.enum(["true", "false"])])
    .transform((val) => (typeof val === "boolean" ? val : val === "true"));

export const envSchema = z.object({
    NODE_ENV: z
        .enum(["development", "production", "test"])
        .default("development"),

    PORT: z.coerce.number().int().positive().default(5000),

    CLIENT_URL: z
        .string()
        .url()
        .default("http://localhost:3000"),

    API_PREFIX: z.string().default("/api/v1"),

    DATABASE_URL: z
        .string()
        .trim()
        .min(1, "DATABASE_URL is required"),

    JWT_ACCESS_SECRET: z
        .string()
        .min(32, "JWT_ACCESS_SECRET must be at least 32 characters"),

    JWT_ACCESS_EXPIRES_IN: z
        .string()
        .trim()
        .min(2)
        .default("15m"),

    JWT_ISSUER: z
        .string()
        .trim()
        .min(1)
        .default("finflow-enterprise-api"),

    JWT_AUDIENCE: z
        .string()
        .trim()
        .min(1)
        .default("finflow-enterprise-web"),

    REFRESH_TOKEN_EXPIRES_IN_DAYS: z.coerce
        .number()
        .int()
        .min(1)
        .max(90)
        .default(7),

    COOKIE_NAME: z
        .string()
        .trim()
        .min(1)
        .default("finflow_refresh_token"),

    COOKIE_SECURE: booleanStringSchema.default(false),

    COOKIE_SAME_SITE: z
        .enum(["lax", "strict", "none"])
        .default("lax"),

    PASSWORD_RESET_EXPIRES_IN_MINUTES: z.coerce
        .number()
        .int()
        .min(5)
        .max(120)
        .default(20),
});

export type AppEnv = z.infer<typeof envSchema>;

export function parseEnv(rawEnv: Record<string, unknown>): AppEnv {
    const parsed = envSchema.safeParse(rawEnv);
    if (!parsed.success) {
        throw new Error(
            `Invalid environment configuration: ${JSON.stringify(parsed.error.flatten().fieldErrors)}`
        );
    }
    return parsed.data;
}

let resolvedEnv: AppEnv;

try {
    resolvedEnv = parseEnv(process.env);
} catch (error) {
    console.error(error instanceof Error ? error.message : "Invalid environment configuration");
    process.exit(1);
}

export const env: AppEnv = resolvedEnv;
