import type { OrganizationContext } from "../../common/types/express.js";
import type { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import {
  TenantResourceNotFoundError,
  createTenantScope,
} from "../../infrastructure/database/tenant-scope.js";
import type {
  CreateCustomerAddressInput,
  CreateCustomerContactInput,
  UpdateCustomerAddressInput,
  UpdateCustomerContactInput,
} from "./customers.schemas.js";
import {
  CustomerConflictError,
  type CustomerAddressDetail,
  type CustomerContactDetail,
} from "./customers.service.js";

export interface SubresourceMutationDependencies {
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

async function requireActiveOrInactiveCustomer(
  tx: Prisma.TransactionClient,
  organizationId: string,
  customerId: string,
  allowArchived: boolean,
): Promise<{
  id: string;
  customerCode: string;
  status: string;
  deletedAt: Date | null;
}> {
  const customer = await tx.customer.findFirst({
    where: {
      id: customerId,
      organizationId,
    },
    select: {
      id: true,
      customerCode: true,
      status: true,
      deletedAt: true,
    },
  });

  if (!customer) {
    throw new TenantResourceNotFoundError("Customer not found");
  }

  if (customer.status === "ARCHIVED" || customer.deletedAt !== null) {
    if (!allowArchived) {
      throw new CustomerConflictError(
        "Archived customers cannot modify addresses or contacts",
      );
    }
    throw new TenantResourceNotFoundError("Customer not found");
  }

  return customer;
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
} satisfies Prisma.CustomerAddressSelect;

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
} satisfies Prisma.CustomerContactSelect;

export async function listCustomerAddresses(
  ctx: OrganizationContext,
  customerId: string,
): Promise<CustomerAddressDetail[]> {
  const tenant = createTenantScope(ctx);

  return prisma.$transaction(async (tx) => {
    await requireActiveOrInactiveCustomer(
      tx,
      tenant.organizationId,
      customerId,
      true,
    );

    return tx.customerAddress.findMany({
      where: tenant.where({ customerId }),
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

export async function createCustomerAddress(
  ctx: OrganizationContext,
  customerId: string,
  input: CreateCustomerAddressInput,
): Promise<CustomerAddressDetail> {
  const tenant = createTenantScope(ctx);

  return prisma.$transaction(async (tx) => {
    const customer = await requireActiveOrInactiveCustomer(
      tx,
      tenant.organizationId,
      customerId,
      false,
    );

    let clearedPreviousDefault = false;
    if (input.isDefault) {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`customer_default_addr:${customer.id}:${input.addressType}`}))`;

      const unsetResult = await tx.customerAddress.updateMany({
        where: tenant.where({
          customerId: customer.id,
          addressType: input.addressType,
          isDefault: true,
        }),
        data: { isDefault: false },
      });
      clearedPreviousDefault = unsetResult.count > 0;
    }

    const address = await tx.customerAddress.create({
      data: tenant.createData({
        customerId: customer.id,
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

    await tx.customerActivity.create({
      data: tenant.createData({
        customerId: customer.id,
        actorUserId: ctx.userId,
        activityType: "CUSTOMER_ADDRESS_ADDED" as const,
        description: `Added ${address.addressType} address for ${customer.customerCode}.`,
        metadata: {
          addressId: address.id,
          addressType: address.addressType,
          isDefault: address.isDefault,
        },
      }),
    });

    if (address.isDefault && clearedPreviousDefault) {
      await tx.customerActivity.create({
        data: tenant.createData({
          customerId: customer.id,
          actorUserId: ctx.userId,
          activityType: "DEFAULT_ADDRESS_CHANGED" as const,
          description: `Changed default ${address.addressType} address for ${customer.customerCode}.`,
          metadata: {
            addressId: address.id,
            addressType: address.addressType,
          },
        }),
      });
    }

    return address;
  });
}

export async function updateCustomerAddress(
  ctx: OrganizationContext,
  customerId: string,
  addressId: string,
  input: UpdateCustomerAddressInput,
): Promise<CustomerAddressDetail> {
  const tenant = createTenantScope(ctx);

  return prisma.$transaction(async (tx) => {
    const customer = await requireActiveOrInactiveCustomer(
      tx,
      tenant.organizationId,
      customerId,
      false,
    );

    if (input.isDefault === true) {
      const targetType = input.addressType ?? (
        await tx.customerAddress.findFirst({
          where: tenant.where({ id: addressId, customerId: customer.id }),
          select: { addressType: true },
        })
      )?.addressType;

      if (targetType) {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`customer_default_addr:${customer.id}:${targetType}`}))`;
      }
    }

    const existing = await tx.customerAddress.findFirst({
      where: tenant.where({ id: addressId, customerId: customer.id }),
      select: addressSelect,
    });

    if (!existing) {
      throw new TenantResourceNotFoundError("Customer address not found");
    }

    const nextAddressType = input.addressType ?? existing.addressType;
    const nextIsDefault = input.isDefault ?? existing.isDefault;
    const becomingDefault =
      nextIsDefault &&
      (!existing.isDefault || nextAddressType !== existing.addressType);

    if (input.isDefault === true || becomingDefault) {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`customer_default_addr:${customer.id}:${nextAddressType}`}))`;

      await tx.customerAddress.updateMany({
        where: tenant.where({
          customerId: customer.id,
          addressType: nextAddressType,
          isDefault: true,
          id: { not: existing.id },
        }),
        data: { isDefault: false },
      });
    }

    const updateData: Prisma.CustomerAddressUpdateInput = {};
    if (input.addressType !== undefined) updateData.addressType = input.addressType;
    if (input.addressLine1 !== undefined) updateData.addressLine1 = input.addressLine1;
    if (input.addressLine2 !== undefined) updateData.addressLine2 = input.addressLine2;
    if (input.city !== undefined) updateData.city = input.city;
    if (input.state !== undefined) updateData.state = input.state;
    if (input.postalCode !== undefined) updateData.postalCode = input.postalCode;
    if (input.country !== undefined) updateData.country = input.country;
    if (input.isDefault !== undefined) updateData.isDefault = input.isDefault;

    const updated = await tx.customerAddress.update({
      where: { id: existing.id },
      data: updateData,
      select: addressSelect,
    });

    await tx.customerActivity.create({
      data: tenant.createData({
        customerId: customer.id,
        actorUserId: ctx.userId,
        activityType: "CUSTOMER_ADDRESS_UPDATED" as const,
        description: `Updated ${updated.addressType} address for ${customer.customerCode}.`,
        metadata: {
          addressId: updated.id,
          addressType: updated.addressType,
        },
      }),
    });

    if (becomingDefault) {
      await tx.customerActivity.create({
        data: tenant.createData({
          customerId: customer.id,
          actorUserId: ctx.userId,
          activityType: "DEFAULT_ADDRESS_CHANGED" as const,
          description: `Set default ${updated.addressType} address for ${customer.customerCode}.`,
          metadata: {
            addressId: updated.id,
            addressType: updated.addressType,
          },
        }),
      });
    }

    return updated;
  });
}

export async function deleteCustomerAddress(
  ctx: OrganizationContext,
  customerId: string,
  addressId: string,
  deps?: SubresourceMutationDependencies,
): Promise<{ id: string }> {
  const tenant = createTenantScope(ctx);

  return prisma.$transaction(async (tx) => {
    const customer = await requireActiveOrInactiveCustomer(
      tx,
      tenant.organizationId,
      customerId,
      false,
    );

    const existing = await tx.customerAddress.findFirst({
      where: tenant.where({ id: addressId, customerId: customer.id }),
      select: { id: true, addressType: true },
    });

    if (!existing) {
      throw new TenantResourceNotFoundError("Customer address not found");
    }

    try {
      if (deps?.onBeforeDelete) {
        await deps.onBeforeDelete(tx);
      }
      await tx.customerAddress.delete({
        where: { id: existing.id },
      });
    } catch (error) {
      if (isForeignKeyConstraintError(error)) {
        throw new CustomerConflictError(
          "Cannot delete address referenced by existing financial records",
        );
      }
      throw error;
    }

    await tx.customerActivity.create({
      data: tenant.createData({
        customerId: customer.id,
        actorUserId: ctx.userId,
        activityType: "CUSTOMER_ADDRESS_REMOVED" as const,
        description: `Removed ${existing.addressType} address from ${customer.customerCode}.`,
        metadata: {
          addressId: existing.id,
          addressType: existing.addressType,
        },
      }),
    });

    return { id: existing.id };
  });
}

export async function listCustomerContacts(
  ctx: OrganizationContext,
  customerId: string,
): Promise<CustomerContactDetail[]> {
  const tenant = createTenantScope(ctx);

  return prisma.$transaction(async (tx) => {
    await requireActiveOrInactiveCustomer(
      tx,
      tenant.organizationId,
      customerId,
      true,
    );

    return tx.customerContact.findMany({
      where: tenant.where({ customerId }),
      orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }, { id: "asc" }],
      select: contactSelect,
    });
  });
}

export async function createCustomerContact(
  ctx: OrganizationContext,
  customerId: string,
  input: CreateCustomerContactInput,
): Promise<CustomerContactDetail> {
  const tenant = createTenantScope(ctx);

  return prisma.$transaction(async (tx) => {
    const customer = await requireActiveOrInactiveCustomer(
      tx,
      tenant.organizationId,
      customerId,
      false,
    );

    if (input.email) {
      const duplicate = await tx.customerContact.findFirst({
        where: tenant.where({
          customerId: customer.id,
          email: { equals: input.email, mode: "insensitive" as const },
        }),
        select: { id: true },
      });
      if (duplicate) {
        throw new CustomerConflictError(
          "A contact with this email already exists for this customer",
        );
      }
    }

    let clearedPreviousPrimary = false;
    if (input.isPrimary) {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`customer_primary_contact:${customer.id}`}))`;

      const unsetResult = await tx.customerContact.updateMany({
        where: tenant.where({
          customerId: customer.id,
          isPrimary: true,
        }),
        data: { isPrimary: false },
      });
      clearedPreviousPrimary = unsetResult.count > 0;
    }

    const contact = await tx.customerContact.create({
      data: tenant.createData({
        customerId: customer.id,
        firstName: input.firstName,
        lastName: input.lastName,
        email: input.email ?? null,
        phone: input.phone ?? null,
        designation: input.designation ?? null,
        isPrimary: input.isPrimary,
      }),
      select: contactSelect,
    });

    await tx.customerActivity.create({
      data: tenant.createData({
        customerId: customer.id,
        actorUserId: ctx.userId,
        activityType: "CUSTOMER_CONTACT_ADDED" as const,
        description: `Added contact ${contact.firstName} ${contact.lastName} to ${customer.customerCode}.`,
        metadata: {
          contactId: contact.id,
          isPrimary: contact.isPrimary,
        },
      }),
    });

    if (contact.isPrimary && clearedPreviousPrimary) {
      await tx.customerActivity.create({
        data: tenant.createData({
          customerId: customer.id,
          actorUserId: ctx.userId,
          activityType: "PRIMARY_CONTACT_CHANGED" as const,
          description: `Changed primary contact for ${customer.customerCode}.`,
          metadata: {
            contactId: contact.id,
          },
        }),
      });
    }

    return contact;
  });
}

export async function updateCustomerContact(
  ctx: OrganizationContext,
  customerId: string,
  contactId: string,
  input: UpdateCustomerContactInput,
): Promise<CustomerContactDetail> {
  const tenant = createTenantScope(ctx);

  return prisma.$transaction(async (tx) => {
    const customer = await requireActiveOrInactiveCustomer(
      tx,
      tenant.organizationId,
      customerId,
      false,
    );

    if (input.isPrimary === true) {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`customer_primary_contact:${customer.id}`}))`;
    }

    const existing = await tx.customerContact.findFirst({
      where: tenant.where({ id: contactId, customerId: customer.id }),
      select: contactSelect,
    });

    if (!existing) {
      throw new TenantResourceNotFoundError("Customer contact not found");
    }

    if (input.email && input.email !== existing.email) {
      const duplicate = await tx.customerContact.findFirst({
        where: tenant.where({
          customerId: customer.id,
          email: { equals: input.email, mode: "insensitive" as const },
          id: { not: existing.id },
        }),
        select: { id: true },
      });
      if (duplicate) {
        throw new CustomerConflictError(
          "A contact with this email already exists for this customer",
        );
      }
    }

    const becomingPrimary = Boolean(input.isPrimary) && !existing.isPrimary;
    if (input.isPrimary === true || becomingPrimary) {
      await tx.customerContact.updateMany({
        where: tenant.where({
          customerId: customer.id,
          isPrimary: true,
          id: { not: existing.id },
        }),
        data: { isPrimary: false },
      });
    }

    const updateData: Prisma.CustomerContactUpdateInput = {};
    if (input.firstName !== undefined) updateData.firstName = input.firstName;
    if (input.lastName !== undefined) updateData.lastName = input.lastName;
    if (input.email !== undefined) updateData.email = input.email;
    if (input.phone !== undefined) updateData.phone = input.phone;
    if (input.designation !== undefined) updateData.designation = input.designation;
    if (input.isPrimary !== undefined) updateData.isPrimary = input.isPrimary;

    const updated = await tx.customerContact.update({
      where: { id: existing.id },
      data: updateData,
      select: contactSelect,
    });

    await tx.customerActivity.create({
      data: tenant.createData({
        customerId: customer.id,
        actorUserId: ctx.userId,
        activityType: "CUSTOMER_CONTACT_UPDATED" as const,
        description: `Updated contact ${updated.firstName} ${updated.lastName} for ${customer.customerCode}.`,
        metadata: {
          contactId: updated.id,
          isPrimary: updated.isPrimary,
        },
      }),
    });

    if (becomingPrimary) {
      await tx.customerActivity.create({
        data: tenant.createData({
          customerId: customer.id,
          actorUserId: ctx.userId,
          activityType: "PRIMARY_CONTACT_CHANGED" as const,
          description: `Set primary contact for ${customer.customerCode}.`,
          metadata: {
            contactId: updated.id,
          },
        }),
      });
    }

    return updated;
  });
}

export async function deleteCustomerContact(
  ctx: OrganizationContext,
  customerId: string,
  contactId: string,
  deps?: SubresourceMutationDependencies,
): Promise<{ id: string }> {
  const tenant = createTenantScope(ctx);

  return prisma.$transaction(async (tx) => {
    const customer = await requireActiveOrInactiveCustomer(
      tx,
      tenant.organizationId,
      customerId,
      false,
    );

    const existing = await tx.customerContact.findFirst({
      where: tenant.where({ id: contactId, customerId: customer.id }),
      select: { id: true, firstName: true, lastName: true },
    });

    if (!existing) {
      throw new TenantResourceNotFoundError("Customer contact not found");
    }

    try {
      if (deps?.onBeforeDelete) {
        await deps.onBeforeDelete(tx);
      }
      await tx.customerContact.delete({
        where: { id: existing.id },
      });
    } catch (error) {
      if (isForeignKeyConstraintError(error)) {
        throw new CustomerConflictError(
          "Cannot delete contact referenced by existing financial records",
        );
      }
      throw error;
    }

    await tx.customerActivity.create({
      data: tenant.createData({
        customerId: customer.id,
        actorUserId: ctx.userId,
        activityType: "CUSTOMER_CONTACT_REMOVED" as const,
        description: `Removed contact ${existing.firstName} ${existing.lastName} from ${customer.customerCode}.`,
        metadata: {
          contactId: existing.id,
        },
      }),
    });

    return { id: existing.id };
  });
}
