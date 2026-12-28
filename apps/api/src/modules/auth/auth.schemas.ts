import { z } from "zod";
import { normalizeEmail } from "../../common/utils/auth-crypto.js";

const normalizedEmailSchema = z
  .string({ error: "Email is required" })
  .trim()
  .min(1, "Email is required")
  .max(320, "Email must be 320 characters or fewer")
  .email("Please provide a valid email address")
  .transform((value) => normalizeEmail(value));

/**
 * Shared password policy for password creation/reset/change:
 * - Minimum 12 characters
 * - Maximum 128 characters (safe upper bound for Argon2id)
 * - Does not silently trim or transform passwords
 */
export const passwordPolicySchema = z
  .string({ error: "Password is required" })
  .min(12, "Password must be at least 12 characters")
  .max(128, "Password must be 128 characters or fewer");

export const registerSchema = z.object({
  firstName: z
    .string({ error: "First name is required" })
    .trim()
    .min(1, "First name is required")
    .max(100, "First name must be 100 characters or fewer"),
  lastName: z
    .string({ error: "Last name is required" })
    .trim()
    .min(1, "Last name is required")
    .max(100, "Last name must be 100 characters or fewer"),
  email: normalizedEmailSchema,
  password: passwordPolicySchema,
});

export const loginSchema = z.object({
  email: normalizedEmailSchema,
  password: z
    .string({ error: "Password is required" })
    .min(1, "Password is required")
    .max(128, "Password must be 128 characters or fewer"),
});

export const forgotPasswordSchema = z.object({
  email: normalizedEmailSchema,
});

export const resetPasswordSchema = z.object({
  token: z
    .string({ error: "Reset token is required" })
    .trim()
    .min(1, "Reset token is required")
    .max(256, "Invalid reset token"),
  newPassword: passwordPolicySchema,
});

export const changePasswordSchema = z.object({
  currentPassword: z
    .string({ error: "Current password is required" })
    .min(1, "Current password is required")
    .max(128, "Password must be 128 characters or fewer"),
  newPassword: passwordPolicySchema,
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
