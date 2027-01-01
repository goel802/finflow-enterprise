import { z } from "zod";

export const createUserSchema = z
  .object({
    firstName: z.string().trim().min(1, "firstName is required").max(100),
    lastName: z.string().trim().min(1, "lastName is required").max(100),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email("Invalid email address")
      .max(320),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .max(128, "Password cannot exceed 128 characters"),
  })
  .strict();

export const listUsersQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    search: z.string().trim().max(150).optional(),
    status: z
      .enum(["ACTIVE", "INACTIVE", "SUSPENDED", "PENDING_VERIFICATION"])
      .optional(),
    membershipStatus: z
      .enum(["ACTIVE", "INVITED", "SUSPENDED", "REMOVED"])
      .optional(),
    sortBy: z
      .enum(["createdAt", "firstName", "lastName", "email", "status"])
      .default("createdAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict();

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;

export const userIdParamSchema = z
  .object({
    userId: z.string().trim().min(1, "userId is required").max(100),
  })
  .strict();

export const updateUserProfileSchema = z
  .object({
    firstName: z.string().trim().min(1).max(100).optional(),
    lastName: z.string().trim().min(1).max(100).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.firstName === undefined && data.lastName === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "At least one updatable field (firstName or lastName) is required",
      });
    }
  });

export const updateUserStatusSchema = z
  .object({
    status: z.enum(["ACTIVE", "SUSPENDED"]),
    reason: z.string().trim().min(1).max(500).optional(),
  })
  .strict();

export type UpdateUserProfileInput = z.infer<typeof updateUserProfileSchema>;
export type UpdateUserStatusInput = z.infer<typeof updateUserStatusSchema>;

export const userRoleParamSchema = z
  .object({
    userId: z.string().trim().min(1, "userId is required").max(100),
    roleId: z.string().trim().min(1, "roleId is required").max(100),
  })
  .strict();

export const assignUserRolesSchema = z
  .object({
    roleIds: z
      .array(z.string().trim().min(1).max(100))
      .min(1, "At least one roleId is required")
      .max(50, "Cannot assign more than 50 roles at once"),
  })
  .strict()
  .superRefine((data, ctx) => {
    const seen = new Set<string>();
    for (let i = 0; i < data.roleIds.length; i++) {
      const id = data.roleIds[i]!;
      if (seen.has(id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["roleIds", i],
          message: `Duplicate roleId "${id}"`,
        });
      }
      seen.add(id);
    }
  });

export type AssignUserRolesInput = z.infer<typeof assignUserRolesSchema>;
