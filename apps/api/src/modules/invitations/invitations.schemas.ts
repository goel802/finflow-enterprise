import { z } from "zod";
import { normalizeEmail } from "../../common/utils/auth-crypto.js";
import { passwordPolicySchema } from "../auth/auth.schemas.js";

const idSchema = z
  .string()
  .trim()
  .min(1, "Identifier is required")
  .max(64, "Invalid identifier");

export const createInvitationSchema = z.object({
  email: z
    .string({ error: "Email is required" })
    .trim()
    .min(1, "Email is required")
    .max(320, "Email must be 320 characters or fewer")
    .email("Please provide a valid email address")
    .transform((v) => normalizeEmail(v)),
  roleIds: z
    .array(idSchema)
    .min(1, "At least one role must be assigned")
    .refine((ids) => new Set(ids).size === ids.length, {
      message: "Duplicate role IDs are not allowed",
    }),
  message: z
    .string()
    .trim()
    .max(500, "Invitation message must be 500 characters or fewer")
    .optional(),
});

export const listInvitationsQuerySchema = z.object({
  status: z
    .enum(["all", "pending", "accepted", "expired", "revoked"])
    .default("all"),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const acceptInvitationSchema = z.object({
  token: z
    .string({ error: "Invitation token is required" })
    .trim()
    .min(1, "Invitation token is required")
    .max(256, "Invalid invitation token"),
  password: passwordPolicySchema.optional(),
  firstName: z.string().trim().min(1).max(100).optional(),
  lastName: z.string().trim().min(1).max(100).optional(),
});

export type CreateInvitationInput = z.infer<typeof createInvitationSchema>;
export type ListInvitationsQuery = z.infer<typeof listInvitationsQuerySchema>;
export type AcceptInvitationInput = z.infer<typeof acceptInvitationSchema>;
