import { z } from "zod";
import { ALL_PERMISSIONS } from "@/features/authorization/data/permissions.catalog";
import type { PermissionKey } from "@/features/authorization/types/authorization.types";

const permissionEnum = z.enum(
  ALL_PERMISSIONS as [PermissionKey, ...PermissionKey[]],
);

export const roleFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Role name must be at least 2 characters.")
    .max(60, "Role name must be 60 characters or fewer."),
  description: z
    .string()
    .trim()
    .min(8, "Description must be at least 8 characters.")
    .max(240, "Description must be 240 characters or fewer."),
  permissions: z
    .array(permissionEnum)
    .min(1, "Select at least one permission for the role."),
});

export type RoleFormValues = z.infer<typeof roleFormSchema>;
