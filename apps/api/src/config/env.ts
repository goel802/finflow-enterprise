import "dotenv/config";
import { z } from "zod";

const booleanStringSchema = z
    .union([z.boolean(), z.enum(["true", "false"])])
    .transform((val) => (typeof val === "boolean" ? val : val === "true"));

export const envSchema = z
    .object({
        NODE_ENV: z
            .enum(["development", "production", "test"])
            .default("development"),

        PORT: z.coerce.number().int().positive().default(5000),

        CLIENT_URL: z
            .string()
            .url("CLIENT_URL must be a valid URL")
            .refine((val) => !val.includes("*"), {
                message: "CLIENT_URL must not contain wildcard '*'",
            })
            .default("http://localhost:3000"),

        API_PREFIX: z.string().default("/api/v1"),

        TRUST_PROXY: z.coerce.number().int().min(0).max(10).default(0),

        DATABASE_URL: z
            .string()
            .trim()
            .min(1, "DATABASE_URL is required"),

        REDIS_URL: z
            .string()
            .trim()
            .min(1, "REDIS_URL cannot be empty")
            .optional(),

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

        CSRF_COOKIE_NAME: z
            .string()
            .trim()
            .min(1)
            .default("finflow_csrf_token"),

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

        INVITATION_EXPIRES_IN_DAYS: z.coerce
            .number()
            .int()
            .min(1)
            .max(30)
            .default(7),

        RATE_LIMIT_FAILURE_POLICY: z
            .enum(["fail_closed", "memory_fallback"])
            .default("fail_closed"),

        RATE_LIMIT_LOGIN_MAX: z.coerce.number().int().min(1).default(5),
        RATE_LIMIT_FORGOT_PASSWORD_MAX: z.coerce.number().int().min(1).default(3),
        RATE_LIMIT_RESET_PASSWORD_MAX: z.coerce.number().int().min(1).default(5),
        RATE_LIMIT_REFRESH_MAX: z.coerce.number().int().min(1).default(10),
        RATE_LIMIT_GENERAL_MAX: z.coerce.number().int().min(1).default(100),

        BANK_ACCOUNT_ENCRYPTION_KEY: z
            .string()
            .trim()
            .min(1)
            .optional(),

        BANK_ACCOUNT_ENCRYPTION_KEY_VERSION: z
            .string()
            .trim()
            .regex(/^v\d+$/, "BANK_ACCOUNT_ENCRYPTION_KEY_VERSION must match v<number>")
            .default("v1"),
    })
    .superRefine((data, ctx) => {
        if (data.NODE_ENV === "production") {
            if (!data.COOKIE_SECURE) {
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    path: ["COOKIE_SECURE"],
                    message: "COOKIE_SECURE must be true in production",
                });
            }
            if (!data.REDIS_URL) {
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    path: ["REDIS_URL"],
                    message: "REDIS_URL is required in production for distributed rate limiting",
                });
            }
            if (!data.BANK_ACCOUNT_ENCRYPTION_KEY) {
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    path: ["BANK_ACCOUNT_ENCRYPTION_KEY"],
                    message: "BANK_ACCOUNT_ENCRYPTION_KEY is required in production",
                });
            }
        }
        if (data.COOKIE_SAME_SITE === "none" && !data.COOKIE_SECURE) {
            ctx.addIssue({
                code: z.ZodIssueCode.custom,
                path: ["COOKIE_SECURE"],
                message: "COOKIE_SECURE must be true when COOKIE_SAME_SITE is 'none'",
            });
        }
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
