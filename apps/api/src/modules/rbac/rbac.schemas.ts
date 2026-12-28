import { z } from "zod";

const idSchema = z
  .string()
  .trim()
  .min(1, "Identifier is required")
  .max(64, "Invalid identifier");

export const listRolesQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  sortBy: z.enum(["name", "createdAt", "updatedAt"]).default("name"),
  sortOrder: z.enum(["asc", "desc"]).default("asc"),
});

export const createRoleSchema = z.object({
  name: z
    .string({ error: "Role name is required" })
    .trim()
    .min(2, "Role name must be at least 2 characters")
    .max(100, "Role name must be 100 characters or fewer"),
  description: z
    .string({ error: "Description is required" })
    .trim()
    .min(1, "Description is required")
    .max(255, "Description must be 255 characters or fewer"),
  permissionIds: z
    .array(idSchema)
    .optional()
    .default([])
    .refine((ids) => new Set(ids).size === ids.length, {
      message: "Duplicate permission IDs are not allowed",
    }),
});

export const updateRoleSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Role name must be at least 2 characters")
      .max(100, "Role name must be 100 characters or fewer")
      .optional(),
    description: z
      .string()
      .trim()
      .min(1, "Description cannot be empty")
      .max(255, "Description must be 255 characters or fewer")
      .optional(),
  })
  .refine((data) => data.name !== undefined || data.description !== undefined, {
    message: "At least one of name or description must be provided",
  });

export const updateRolePermissionsSchema = z.object({
  permissionIds: z
    .array(idSchema)
    .refine((ids) => new Set(ids).size === ids.length, {
      message: "Duplicate permission IDs are not allowed",
    }),
});

export type ListRolesQuery = z.infer<typeof listRolesQuerySchema>;
export type CreateRoleInput = z.infer<typeof createRoleSchema>;
export type UpdateRoleInput = z.infer<typeof updateRoleSchema>;
export type UpdateRolePermissionsInput = z.infer<
  typeof updateRolePermissionsSchema
>;
