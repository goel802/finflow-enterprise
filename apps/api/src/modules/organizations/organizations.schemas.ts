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

export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;
export type ListOrganizationsQuery = z.infer<
  typeof listOrganizationsQuerySchema
>;
export type UpdateOrganizationInput = z.infer<typeof updateOrganizationSchema>;
export type ListMembersQuery = z.infer<typeof listMembersQuerySchema>;
export type UpdateMembershipStatusInput = z.infer<
  typeof updateMembershipStatusSchema
>;
