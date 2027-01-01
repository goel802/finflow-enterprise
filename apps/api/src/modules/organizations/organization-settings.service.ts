import type { Request, RequestHandler } from "express";
import type { OrganizationContext } from "../../common/types/express.js";
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import { requireOrganizationContext } from "../../infrastructure/database/tenant-scope.js";
import { defaultSecurityAuditLogger } from "../auth/security-audit.service.js";
import {
  updateOrganizationSettingsSchema,
  type UpdateOrganizationSettingsInput,
} from "./organization-settings.schemas.js";

/**
 * Idempotently retrieves (or initializes defaults for) the active organization's settings.
 */
export async function getOrInitOrganizationSettings(ctx: OrganizationContext) {
  return prisma.organizationSettings.upsert({
    where: { organizationId: ctx.organizationId },
    create: { organizationId: ctx.organizationId },
    update: {},
    select: {
      id: true,
      organizationId: true,
      legalName: true,
      businessEmail: true,
      businessPhone: true,
      website: true,
      taxRegistrationNumber: true,
      addressLine1: true,
      city: true,
      state: true,
      postalCode: true,
      country: true,
      timezone: true,
      locale: true,
      dateFormat: true,
      timeFormat: true,
      defaultCurrency: true,
      fiscalYearStartMonth: true,
      notificationPreferences: true,
      updatedById: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

/**
 * Partially updates organization settings inside a transaction.
 * Does NOT alter any historical invoice/payment currencies or amounts.
 */
export async function updateOrganizationSettings(
  ctx: OrganizationContext,
  input: UpdateOrganizationSettingsInput,
) {
  const existing = await getOrInitOrganizationSettings(ctx);

  const mergedNotifications = input.notificationPreferences
    ? {
        ...((existing.notificationPreferences as Record<string, unknown> | null) ??
          {}),
        ...input.notificationPreferences,
      }
    : undefined;

  return prisma.organizationSettings.update({
    where: { organizationId: ctx.organizationId },
    data: {
      ...(input.legalName !== undefined ? { legalName: input.legalName } : {}),
      ...(input.businessEmail !== undefined
        ? { businessEmail: input.businessEmail }
        : {}),
      ...(input.businessPhone !== undefined
        ? { businessPhone: input.businessPhone }
        : {}),
      ...(input.website !== undefined ? { website: input.website } : {}),
      ...(input.taxRegistrationNumber !== undefined
        ? { taxRegistrationNumber: input.taxRegistrationNumber }
        : {}),
      ...(input.addressLine1 !== undefined
        ? { addressLine1: input.addressLine1 }
        : {}),
      ...(input.city !== undefined ? { city: input.city } : {}),
      ...(input.state !== undefined ? { state: input.state } : {}),
      ...(input.postalCode !== undefined
        ? { postalCode: input.postalCode }
        : {}),
      ...(input.country !== undefined ? { country: input.country } : {}),
      ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
      ...(input.locale !== undefined ? { locale: input.locale } : {}),
      ...(input.dateFormat !== undefined
        ? { dateFormat: input.dateFormat }
        : {}),
      ...(input.timeFormat !== undefined
        ? { timeFormat: input.timeFormat }
        : {}),
      ...(input.defaultCurrency !== undefined
        ? { defaultCurrency: input.defaultCurrency }
        : {}),
      ...(input.fiscalYearStartMonth !== undefined
        ? { fiscalYearStartMonth: input.fiscalYearStartMonth }
        : {}),
      ...(mergedNotifications !== undefined
        ? {
            notificationPreferences:
              mergedNotifications as Prisma.InputJsonValue,
          }
        : {}),
      updatedById: ctx.userId,
    },
    select: {
      id: true,
      organizationId: true,
      legalName: true,
      businessEmail: true,
      businessPhone: true,
      website: true,
      taxRegistrationNumber: true,
      addressLine1: true,
      city: true,
      state: true,
      postalCode: true,
      country: true,
      timezone: true,
      locale: true,
      dateFormat: true,
      timeFormat: true,
      defaultCurrency: true,
      fiscalYearStartMonth: true,
      notificationPreferences: true,
      updatedById: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

function recordSettingsAudit(req: Request, userId: string, orgId: string): void {
  const reqIdHeader = req.get("x-request-id");
  const requestId =
    typeof req.id === "string"
      ? req.id
      : typeof req.id === "number"
        ? String(req.id)
        : (reqIdHeader ?? null);
  defaultSecurityAuditLogger.record({
    eventType: "ORGANIZATION_UPDATED",
    userId,
    organizationId: orgId,
    action: "settings.update",
    resource: orgId,
    requestId,
    ipAddress: req.ip ? req.ip.slice(0, 45) : null,
    userAgent: req.get("user-agent")?.slice(0, 512) ?? null,
    outcome: "success",
  });
}

export const getOrganizationSettingsController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const settings = await getOrInitOrganizationSettings(ctx);
    res.status(200).json({ success: true, data: settings });
  } catch (error) {
    next(error);
  }
};

export const updateOrganizationSettingsController: RequestHandler = async (
  req,
  res,
  next,
) => {
  try {
    const ctx = requireOrganizationContext(req);
    const parsed = updateOrganizationSettingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: "Invalid organization settings payload",
        errors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const updated = await updateOrganizationSettings(ctx, parsed.data);
    recordSettingsAudit(req, ctx.userId, ctx.organizationId);
    res.status(200).json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
};
