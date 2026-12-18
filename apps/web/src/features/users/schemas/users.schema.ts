import { z } from "zod";

export const invitePersonalSchema = z.object({
  firstName: z.string().trim().min(2, "First name is required."),
  lastName: z.string().trim().min(2, "Last name is required."),
  email: z.string().trim().email("Enter a valid corporate email address."),
});

export const inviteOrganizationSchema = z.object({
  jobTitle: z.string().trim().min(2, "Job title is required."),
  department: z.string().trim().min(2, "Department is required."),
  location: z.string().trim().min(2, "Office or region is required."),
});

export const inviteRoleSchema = z.object({
  roleId: z.string().min(1, "Select a role for the invited user."),
});

export const inviteUserWizardSchema = invitePersonalSchema
  .merge(inviteOrganizationSchema)
  .merge(inviteRoleSchema);

export type InviteUserWizardValues = z.infer<typeof inviteUserWizardSchema>;

export const updateUserSchema = z.object({
  firstName: z.string().trim().min(2, "First name is required."),
  lastName: z.string().trim().min(2, "Last name is required."),
  jobTitle: z.string().trim().min(2, "Job title is required."),
  department: z.string().trim().min(2, "Department is required."),
  location: z.string().trim().min(2, "Location is required."),
  roleId: z.string().min(1, "Select a role."),
  mfaEnabled: z.boolean(),
});

export type UpdateUserValues = z.infer<typeof updateUserSchema>;
