import { z } from "zod";

export const createOrganizationSchema = z.object({
  name: z
    .string({ error: "Organization name is required" })
    .trim()
    .min(2, "Organization name must be at least 2 characters")
    .max(150, "Organization name must be 150 characters or fewer"),
});

export const listOrganizationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const updateOrganizationSchema = z.object({
  name: z
    .string({ error: "Organization name is required" })
    .trim()
    .min(2, "Organization name must be at least 2 characters")
    .max(150, "Organization name must be 150 characters or fewer"),
});

export const listMembersQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  status: z.enum(["ACTIVE", "INVITED", "SUSPENDED", "REMOVED"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const updateMembershipStatusSchema = z.object({
  status: z.enum(["ACTIVE", "SUSPENDED"]),
});

export const assignMemberRolesSchema = z.object({
  roleIds: z
    .array(z.string().trim().min(1, "Role ID cannot be empty"))
    .min(1, "At least one role ID is required")
    .max(25, "Cannot assign more than 25 roles at once")
    .refine((ids) => new Set(ids).size === ids.length, {
      message: "Duplicate role IDs are not allowed",
    }),
});

export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;
export type ListOrganizationsQuery = z.infer<
  typeof listOrganizationsQuerySchema
>;
export type UpdateOrganizationInput = z.infer<typeof updateOrganizationSchema>;
export type ListMembersQuery = z.infer<typeof listMembersQuerySchema>;
export type UpdateMembershipStatusInput = z.infer<
  typeof updateMembershipStatusSchema
>;
export type AssignMemberRolesInput = z.infer<typeof assignMemberRolesSchema>;
