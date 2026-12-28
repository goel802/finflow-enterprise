import { z } from "zod";
import { normalizeEmail } from "../../common/utils/auth-crypto.js";

export const loginSchema = z.object({
  email: z
    .string({ error: "Email is required" })
    .trim()
    .min(1, "Email is required")
    .max(320, "Email must be 320 characters or fewer")
    .email("Please provide a valid email address")
    .transform((value) => normalizeEmail(value)),
  password: z
    .string({ error: "Password is required" })
    .min(1, "Password is required")
    .max(128, "Password must be 128 characters or fewer"),
});

export type LoginInput = z.infer<typeof loginSchema>;
