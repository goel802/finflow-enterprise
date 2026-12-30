import type { OrganizationContext } from "../../common/types/express.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import {
  TenantResourceNotFoundError,
  createTenantScope,
} from "../../infrastructure/database/tenant-scope.js";
import type {
  CreatePartnerAddressInput,
  CreatePartnerContactInput,
  UpdatePartnerAddressInput,
  UpdatePartnerContactInput,
} from "./partners.schemas.js";
import {
  PartnerConflictError,
  type PartnerAddressDetail,
  type PartnerContactDetail,
} from "./partners.service.js";

export interface PartnerSubresourceMutationDependencies {
  onBeforeDelete?: (tx: Prisma.TransactionClient) => Promise<void>;
}

function isForeignKeyConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2003"
  );
}

async function requireNonArchivedPartner(
  tx: Prisma.TransactionClient,
  organizationId: string,
  partnerId: string,
  isReadOnly: boolean,
): Promise<{
  id: string;
  partnerCode: string;
}> {
  const partner = await tx.partner.findFirst({
    where: {
      id: partnerId,
      organizationId,
    },
    select: {
      id: true,
      partnerCode: true,
      status: true,
      deletedAt: true,
    },
  });

  if (!partner) {
    throw new TenantResourceNotFoundError("Partner not found");
  }

  if (partner.status === "ARCHIVED" || partner.deletedAt !== null) {
    if (isReadOnly) {
      throw new TenantResourceNotFoundError("Partner not found");
    }
    throw new PartnerConflictError(
      "Archived partners cannot modify addresses or contacts",
    );
  }

  return { id: partner.id, partnerCode: partner.partnerCode };
}

const addressSelect = {
  id: true,
  addressType: true,
  addressLine1: true,
  addressLine2: true,
  city: true,
  state: true,
  postalCode: true,
  country: true,
  isDefault: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.PartnerAddressSelect;

const contactSelect = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  phone: true,
  designation: true,
  isPrimary: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.PartnerContactSelect;

export async function listPartnerAddresses(
  ctx: OrganizationContext,
  partnerId: string,
): Promise<PartnerAddressDetail[]> {
  const tenant = createTenantScope(ctx);

  return prisma.$transaction(async (tx) => {
    await requireNonArchivedPartner(tx, tenant.organizationId, partnerId, true);

    return tx.partnerAddress.findMany({
      where: tenant.where({ partnerId }),
      orderBy: [
        { isDefault: "desc" },
        { addressType: "asc" },
        { createdAt: "asc" },
        { id: "asc" },
      ],
      select: addressSelect,
    });
  });
}

export async function createPartnerAddress(
  ctx: OrganizationContext,
  partnerId: string,
  input: CreatePartnerAddressInput,
): Promise<PartnerAddressDetail> {
  const tenant = createTenantScope(ctx);

  return prisma.$transaction(async (tx) => {
    const partner = await requireNonArchivedPartner(
      tx,
      tenant.organizationId,
      partnerId,
      false,
    );

    let clearedPreviousDefault = false;
    if (input.isDefault) {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`partner_default_addr:${partner.id}`}))`;

      const unsetResult = await tx.partnerAddress.updateMany({
        where: tenant.where({
          partnerId: partner.id,
          isDefault: true,
        }),
        data: { isDefault: false },
      });
      clearedPreviousDefault = unsetResult.count > 0;
    }

    const address = await tx.partnerAddress.create({
      data: tenant.createData({
        partnerId: partner.id,
        addressType: input.addressType,
        addressLine1: input.addressLine1,
        addressLine2: input.addressLine2 ?? null,
        city: input.city,
        state: input.state ?? null,
        postalCode: input.postalCode ?? null,
        country: input.country,
        isDefault: input.isDefault,
      }),
      select: addressSelect,
    });

    await tx.partnerActivity.create({
      data: tenant.createData({
        partnerId: partner.id,
        actorUserId: ctx.userId,
        activityType: "PARTNER_ADDRESS_CREATED" as const,
        description: `Created ${address.addressType} address for ${partner.partnerCode}.`,
        metadata: {
          recordId: address.id,
          addressType: address.addressType,
          isDefault: address.isDefault,
        },
      }),
    });

    if (address.isDefault && clearedPreviousDefault) {
      await tx.partnerActivity.create({
        data: tenant.createData({
          partnerId: partner.id,
          actorUserId: ctx.userId,
          activityType: "PARTNER_DEFAULT_ADDRESS_CHANGED" as const,
          description: `Changed default address for ${partner.partnerCode}.`,
          metadata: { recordId: address.id },
        }),
      });
    }

    return address;
  });
}

export async function updatePartnerAddress(
  ctx: OrganizationContext,
  partnerId: string,
  addressId: string,
  input: UpdatePartnerAddressInput,
): Promise<PartnerAddressDetail> {
  const tenant = createTenantScope(ctx);

  return prisma.$transaction(async (tx) => {
    const partner = await requireNonArchivedPartner(
      tx,
      tenant.organizationId,
      partnerId,
      false,
    );

    if (input.isDefault === true) {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`partner_default_addr:${partner.id}`}))`;
    }

    const existing = await tx.partnerAddress.findFirst({
      where: tenant.where({ id: addressId, partnerId: partner.id }),
      select: addressSelect,
    });

    if (!existing) {
      throw new TenantResourceNotFoundError("Partner address not found");
    }

    if (input.isDefault === true) {
      await tx.partnerAddress.updateMany({
        where: tenant.where({
          partnerId: partner.id,
          isDefault: true,
          id: { not: existing.id },
        }),
        data: { isDefault: false },
      });
    }

    const changedFields: string[] = [];
    const updateData: Prisma.PartnerAddressUpdateInput = {};
    if (input.addressType !== undefined) {
      updateData.addressType = input.addressType;
      changedFields.push("addressType");
    }
    if (input.addressLine1 !== undefined) {
      updateData.addressLine1 = input.addressLine1;
      changedFields.push("addressLine1");
    }
    if (input.addressLine2 !== undefined) {
      updateData.addressLine2 = input.addressLine2;
      changedFields.push("addressLine2");
    }
    if (input.city !== undefined) {
      updateData.city = input.city;
      changedFields.push("city");
    }
    if (input.state !== undefined) {
      updateData.state = input.state;
      changedFields.push("state");
    }
    if (input.postalCode !== undefined) {
      updateData.postalCode = input.postalCode;
      changedFields.push("postalCode");
    }
    if (input.country !== undefined) {
      updateData.country = input.country;
      changedFields.push("country");
    }
    if (input.isDefault !== undefined) {
      updateData.isDefault = input.isDefault;
      changedFields.push("isDefault");
    }

    const updated = await tx.partnerAddress.update({
      where: { id: existing.id },
      data: updateData,
      select: addressSelect,
    });

    await tx.partnerActivity.create({
      data: tenant.createData({
        partnerId: partner.id,
        actorUserId: ctx.userId,
        activityType: "PARTNER_ADDRESS_UPDATED" as const,
        description: `Updated address for ${partner.partnerCode}.`,
        metadata: {
          recordId: updated.id,
          changedFields,
        },
      }),
    });

    if (input.isDefault === true && !existing.isDefault) {
      await tx.partnerActivity.create({
        data: tenant.createData({
          partnerId: partner.id,
          actorUserId: ctx.userId,
          activityType: "PARTNER_DEFAULT_ADDRESS_CHANGED" as const,
          description: `Set default address for ${partner.partnerCode}.`,
          metadata: { recordId: updated.id },
        }),
      });
    }

    return updated;
  });
}

export async function setDefaultPartnerAddress(
  ctx: OrganizationContext,
  partnerId: string,
  addressId: string,
): Promise<PartnerAddressDetail> {
  const tenant = createTenantScope(ctx);

  return prisma.$transaction(async (tx) => {
    const partner = await requireNonArchivedPartner(
      tx,
      tenant.organizationId,
      partnerId,
      false,
    );

    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`partner_default_addr:${partner.id}`}))`;

    const existing = await tx.partnerAddress.findFirst({
      where: tenant.where({ id: addressId, partnerId: partner.id }),
      select: addressSelect,
    });

    if (!existing) {
      throw new TenantResourceNotFoundError("Partner address not found");
    }

    await tx.partnerAddress.updateMany({
      where: tenant.where({
        partnerId: partner.id,
        isDefault: true,
        id: { not: existing.id },
      }),
      data: { isDefault: false },
    });

    const updated = await tx.partnerAddress.update({
      where: { id: existing.id },
      data: { isDefault: true },
      select: addressSelect,
    });

    if (!existing.isDefault) {
      await tx.partnerActivity.create({
        data: tenant.createData({
          partnerId: partner.id,
          actorUserId: ctx.userId,
          activityType: "PARTNER_DEFAULT_ADDRESS_CHANGED" as const,
          description: `Set default address for ${partner.partnerCode}.`,
          metadata: { recordId: updated.id },
        }),
      });
    }

    return updated;
  });
}

export async function deletePartnerAddress(
  ctx: OrganizationContext,
  partnerId: string,
  addressId: string,
  deps?: PartnerSubresourceMutationDependencies,
): Promise<{ id: string }> {
  const tenant = createTenantScope(ctx);

  return prisma.$transaction(async (tx) => {
    const partner = await requireNonArchivedPartner(
      tx,
      tenant.organizationId,
      partnerId,
      false,
    );

    const existing = await tx.partnerAddress.findFirst({
      where: tenant.where({ id: addressId, partnerId: partner.id }),
      select: { id: true, addressType: true },
    });

    if (!existing) {
      throw new TenantResourceNotFoundError("Partner address not found");
    }

    try {
      if (deps?.onBeforeDelete) {
        await deps.onBeforeDelete(tx);
      }
      await tx.partnerAddress.delete({
        where: { id: existing.id },
      });
    } catch (error) {
      if (isForeignKeyConstraintError(error)) {
        throw new PartnerConflictError(
          "Cannot delete address referenced by existing financial records",
        );
      }
      throw error;
    }

    await tx.partnerActivity.create({
      data: tenant.createData({
        partnerId: partner.id,
        actorUserId: ctx.userId,
        activityType: "PARTNER_ADDRESS_DELETED" as const,
        description: `Deleted ${existing.addressType} address from ${partner.partnerCode}.`,
        metadata: { recordId: existing.id },
      }),
    });

    return { id: existing.id };
  });
}

export async function listPartnerContacts(
  ctx: OrganizationContext,
  partnerId: string,
): Promise<PartnerContactDetail[]> {
  const tenant = createTenantScope(ctx);

  return prisma.$transaction(async (tx) => {
    await requireNonArchivedPartner(tx, tenant.organizationId, partnerId, true);

    return tx.partnerContact.findMany({
      where: tenant.where({ partnerId }),
      orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }, { id: "asc" }],
      select: contactSelect,
    });
  });
}

export async function createPartnerContact(
  ctx: OrganizationContext,
  partnerId: string,
  input: CreatePartnerContactInput,
): Promise<PartnerContactDetail> {
  const tenant = createTenantScope(ctx);

  return prisma.$transaction(async (tx) => {
    const partner = await requireNonArchivedPartner(
      tx,
      tenant.organizationId,
      partnerId,
      false,
    );

    let clearedPreviousPrimary = false;
    if (input.isPrimary) {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`partner_primary_contact:${partner.id}`}))`;

      const unsetResult = await tx.partnerContact.updateMany({
        where: tenant.where({
          partnerId: partner.id,
          isPrimary: true,
        }),
        data: { isPrimary: false },
      });
      clearedPreviousPrimary = unsetResult.count > 0;
    }

    const contact = await tx.partnerContact.create({
      data: tenant.createData({
        partnerId: partner.id,
        firstName: input.firstName,
        lastName: input.lastName,
        email: input.email ?? null,
        phone: input.phone ?? null,
        designation: input.designation ?? null,
        isPrimary: input.isPrimary,
      }),
      select: contactSelect,
    });

    await tx.partnerActivity.create({
      data: tenant.createData({
        partnerId: partner.id,
        actorUserId: ctx.userId,
        activityType: "PARTNER_CONTACT_CREATED" as const,
        description: `Created contact for ${partner.partnerCode}.`,
        metadata: {
          recordId: contact.id,
          isPrimary: contact.isPrimary,
        },
      }),
    });

    if (contact.isPrimary && clearedPreviousPrimary) {
      await tx.partnerActivity.create({
        data: tenant.createData({
          partnerId: partner.id,
          actorUserId: ctx.userId,
          activityType: "PARTNER_PRIMARY_CONTACT_CHANGED" as const,
          description: `Changed primary contact for ${partner.partnerCode}.`,
          metadata: { recordId: contact.id },
        }),
      });
    }

    return contact;
  });
}

export async function updatePartnerContact(
  ctx: OrganizationContext,
  partnerId: string,
  contactId: string,
  input: UpdatePartnerContactInput,
): Promise<PartnerContactDetail> {
  const tenant = createTenantScope(ctx);

  return prisma.$transaction(async (tx) => {
    const partner = await requireNonArchivedPartner(
      tx,
      tenant.organizationId,
      partnerId,
      false,
    );

    if (input.isPrimary === true) {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`partner_primary_contact:${partner.id}`}))`;
    }

    const existing = await tx.partnerContact.findFirst({
      where: tenant.where({ id: contactId, partnerId: partner.id }),
      select: contactSelect,
    });

    if (!existing) {
      throw new TenantResourceNotFoundError("Partner contact not found");
    }

    if (input.isPrimary === true) {
      await tx.partnerContact.updateMany({
        where: tenant.where({
          partnerId: partner.id,
          isPrimary: true,
          id: { not: existing.id },
        }),
        data: { isPrimary: false },
      });
    }

    const changedFields: string[] = [];
    const updateData: Prisma.PartnerContactUpdateInput = {};
    if (input.firstName !== undefined) {
      updateData.firstName = input.firstName;
      changedFields.push("firstName");
    }
    if (input.lastName !== undefined) {
      updateData.lastName = input.lastName;
      changedFields.push("lastName");
    }
    if (input.email !== undefined) {
      updateData.email = input.email;
      changedFields.push("email");
    }
    if (input.phone !== undefined) {
      updateData.phone = input.phone;
      changedFields.push("phone");
    }
    if (input.designation !== undefined) {
      updateData.designation = input.designation;
      changedFields.push("designation");
    }
    if (input.isPrimary !== undefined) {
      updateData.isPrimary = input.isPrimary;
      changedFields.push("isPrimary");
    }

    const updated = await tx.partnerContact.update({
      where: { id: existing.id },
      data: updateData,
      select: contactSelect,
    });

    await tx.partnerActivity.create({
      data: tenant.createData({
        partnerId: partner.id,
        actorUserId: ctx.userId,
        activityType: "PARTNER_CONTACT_UPDATED" as const,
        description: `Updated contact for ${partner.partnerCode}.`,
        metadata: {
          recordId: updated.id,
          changedFields,
        },
      }),
    });

    if (input.isPrimary === true && !existing.isPrimary) {
      await tx.partnerActivity.create({
        data: tenant.createData({
          partnerId: partner.id,
          actorUserId: ctx.userId,
          activityType: "PARTNER_PRIMARY_CONTACT_CHANGED" as const,
          description: `Set primary contact for ${partner.partnerCode}.`,
          metadata: { recordId: updated.id },
        }),
      });
    }

    return updated;
  });
}

export async function setPrimaryPartnerContact(
  ctx: OrganizationContext,
  partnerId: string,
  contactId: string,
): Promise<PartnerContactDetail> {
  const tenant = createTenantScope(ctx);

  return prisma.$transaction(async (tx) => {
    const partner = await requireNonArchivedPartner(
      tx,
      tenant.organizationId,
      partnerId,
      false,
    );

    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`partner_primary_contact:${partner.id}`}))`;

    const existing = await tx.partnerContact.findFirst({
      where: tenant.where({ id: contactId, partnerId: partner.id }),
      select: contactSelect,
    });

    if (!existing) {
      throw new TenantResourceNotFoundError("Partner contact not found");
    }

    await tx.partnerContact.updateMany({
      where: tenant.where({
        partnerId: partner.id,
        isPrimary: true,
        id: { not: existing.id },
      }),
      data: { isPrimary: false },
    });

    const updated = await tx.partnerContact.update({
      where: { id: existing.id },
      data: { isPrimary: true },
      select: contactSelect,
    });

    if (!existing.isPrimary) {
      await tx.partnerActivity.create({
        data: tenant.createData({
          partnerId: partner.id,
          actorUserId: ctx.userId,
          activityType: "PARTNER_PRIMARY_CONTACT_CHANGED" as const,
          description: `Set primary contact for ${partner.partnerCode}.`,
          metadata: { recordId: updated.id },
        }),
      });
    }

    return updated;
  });
}

export async function deletePartnerContact(
  ctx: OrganizationContext,
  partnerId: string,
  contactId: string,
  deps?: PartnerSubresourceMutationDependencies,
): Promise<{ id: string }> {
  const tenant = createTenantScope(ctx);

  return prisma.$transaction(async (tx) => {
    const partner = await requireNonArchivedPartner(
      tx,
      tenant.organizationId,
      partnerId,
      false,
    );

    const existing = await tx.partnerContact.findFirst({
      where: tenant.where({ id: contactId, partnerId: partner.id }),
      select: { id: true },
    });

    if (!existing) {
      throw new TenantResourceNotFoundError("Partner contact not found");
    }

    try {
      if (deps?.onBeforeDelete) {
        await deps.onBeforeDelete(tx);
      }
      await tx.partnerContact.delete({
        where: { id: existing.id },
      });
    } catch (error) {
      if (isForeignKeyConstraintError(error)) {
        throw new PartnerConflictError(
          "Cannot delete contact referenced by existing financial records",
        );
      }
      throw error;
    }

    await tx.partnerActivity.create({
      data: tenant.createData({
        partnerId: partner.id,
        actorUserId: ctx.userId,
        activityType: "PARTNER_CONTACT_DELETED" as const,
        description: `Deleted contact from ${partner.partnerCode}.`,
        metadata: { recordId: existing.id },
      }),
    });

    return { id: existing.id };
  });
}
