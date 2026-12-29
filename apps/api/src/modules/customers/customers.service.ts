import type { OrganizationContext } from "../../common/types/express.js";
import type { Prisma } from "../../generated/prisma/client.js";
import type {
  CustomerAddressType,
  CustomerStatus,
  CustomerType,
} from "../../generated/prisma/enums.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import { createTenantScope } from "../../infrastructure/database/tenant-scope.js";
import type { CreateCustomerInput } from "./customers.schemas.js";

const CUSTOMER_CODE_PREFIX = "CUS-";
const CUSTOMER_CODE_PAD = 6;
const MAX_CODE_GENERATION_ATTEMPTS = 5;

export class CustomerCodeConflictError extends Error {
  public readonly statusCode = 409;

  constructor(
    message = "Unable to allocate a unique customer code after multiple attempts",
  ) {
    super(message);
    this.name = "CustomerCodeConflictError";
  }
}

export interface SafeCustomerAddress {
  id: string;
  addressType: CustomerAddressType;
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  state: string | null;
  postalCode: string | null;
  country: string;
  isDefault: boolean;
}

export interface SafeCustomerContact {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  designation: string | null;
  isPrimary: boolean;
}

export interface SafeCustomerResponse {
  id: string;
  customerCode: string;
  customerType: CustomerType;
  firstName: string | null;
  lastName: string | null;
  businessName: string | null;
  email: string | null;
  phone: string | null;
  status: CustomerStatus;
  notes: string | null;
  addresses: SafeCustomerAddress[];
  contacts: SafeCustomerContact[];
  createdAt: Date;
  updatedAt: Date;
}

export function formatCustomerCode(sequenceNumber: number): string {
  return `${CUSTOMER_CODE_PREFIX}${String(sequenceNumber).padStart(CUSTOMER_CODE_PAD, "0")}`;
}

export function parseCustomerCodeSequence(code: string): number {
  if (!code.startsWith(CUSTOMER_CODE_PREFIX)) {
    return 0;
  }
  const numericPart = code.slice(CUSTOMER_CODE_PREFIX.length);
  if (!/^\d+$/.test(numericPart)) {
    return 0;
  }
  const parsed = Number.parseInt(numericPart, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 0;
}

function isCustomerCodeUniqueViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }
  const prismaErr = error as {
    code?: string;
    meta?: { target?: unknown };
  };
  if (prismaErr.code !== "P2002") {
    return false;
  }
  const target = prismaErr.meta?.target;
  if (Array.isArray(target)) {
    return target.includes("customerCode");
  }
  return true;
}

async function resolveNextCustomerSequence(
  tx: Prisma.TransactionClient,
  organizationId: string,
): Promise<number> {
  // Serialize code allocation per organization within PostgreSQL transaction
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`customer_code:${organizationId}`}))`;

  const latest = await tx.customer.findFirst({
    where: {
      organizationId,
      customerCode: { startsWith: CUSTOMER_CODE_PREFIX },
    },
    orderBy: { customerCode: "desc" },
    select: { customerCode: true },
  });

  if (!latest) {
    return 1;
  }
  return parseCustomerCodeSequence(latest.customerCode) + 1;
}

export interface CreateCustomerDependencies {
  allocateCustomerCode?: (
    tx: Prisma.TransactionClient,
    organizationId: string,
    attemptOffset: number,
  ) => Promise<string>;
}

/**
 * Creates a customer, optional addresses, optional contacts, and a CUSTOMER_CREATED
 * activity record atomically within a single Prisma transaction.
 * Always derives organizationId and createdBy from the validated OrganizationContext.
 */
export async function createCustomer(
  ctx: OrganizationContext,
  input: CreateCustomerInput,
  deps?: CreateCustomerDependencies,
): Promise<SafeCustomerResponse> {
  const tenant = createTenantScope(ctx);

  for (let attempt = 0; attempt < MAX_CODE_GENERATION_ATTEMPTS; attempt += 1) {
    try {
      return await prisma.$transaction(async (tx) => {
        const customerCode = deps?.allocateCustomerCode
          ? await deps.allocateCustomerCode(tx, tenant.organizationId, attempt)
          : formatCustomerCode(
              (await resolveNextCustomerSequence(tx, tenant.organizationId)) +
                attempt,
            );

        const customer = await tx.customer.create({
          data: tenant.createData({
            customerCode,
            customerType: input.customerType,
            firstName:
              input.customerType === "INDIVIDUAL"
                ? (input.firstName ?? null)
                : null,
            lastName:
              input.customerType === "INDIVIDUAL"
                ? (input.lastName ?? null)
                : null,
            businessName:
              input.customerType === "BUSINESS"
                ? (input.businessName ?? null)
                : null,
            email: input.email ?? null,
            phone: input.phone ?? null,
            taxId: input.taxId ?? null,
            status: "ACTIVE" as const,
            notes: input.notes ?? null,
            createdBy: ctx.userId,
            updatedBy: ctx.userId,
          }),
          select: {
            id: true,
            customerCode: true,
            customerType: true,
            firstName: true,
            lastName: true,
            businessName: true,
            email: true,
            phone: true,
            status: true,
            notes: true,
            createdAt: true,
            updatedAt: true,
          },
        });

        const addresses: SafeCustomerAddress[] = [];
        for (const addr of input.addresses) {
          const createdAddr = await tx.customerAddress.create({
            data: tenant.createData({
              customerId: customer.id,
              addressType: addr.addressType,
              addressLine1: addr.addressLine1,
              addressLine2: addr.addressLine2 ?? null,
              city: addr.city,
              state: addr.state ?? null,
              postalCode: addr.postalCode ?? null,
              country: addr.country,
              isDefault: addr.isDefault,
            }),
            select: {
              id: true,
              addressType: true,
              addressLine1: true,
              addressLine2: true,
              city: true,
              state: true,
              postalCode: true,
              country: true,
              isDefault: true,
            },
          });
          addresses.push(createdAddr);
        }

        const contacts: SafeCustomerContact[] = [];
        for (const contact of input.contacts) {
          const createdContact = await tx.customerContact.create({
            data: tenant.createData({
              customerId: customer.id,
              firstName: contact.firstName,
              lastName: contact.lastName,
              email: contact.email ?? null,
              phone: contact.phone ?? null,
              designation: contact.designation ?? null,
              isPrimary: contact.isPrimary,
            }),
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              phone: true,
              designation: true,
              isPrimary: true,
            },
          });
          contacts.push(createdContact);
        }

        const displayName =
          customer.customerType === "BUSINESS"
            ? (customer.businessName ?? customer.customerCode)
            : [customer.firstName, customer.lastName]
                .filter(Boolean)
                .join(" ") || customer.customerCode;

        await tx.customerActivity.create({
          data: tenant.createData({
            customerId: customer.id,
            actorUserId: ctx.userId,
            activityType: "CUSTOMER_CREATED" as const,
            description: `Created ${customer.customerType.toLowerCase()} customer ${customer.customerCode} (${displayName}).`,
            metadata: {
              customerCode: customer.customerCode,
              customerType: customer.customerType,
              addressCount: addresses.length,
              contactCount: contacts.length,
            },
          }),
        });

        return {
          ...customer,
          addresses,
          contacts,
        };
      });
    } catch (error) {
      if (isCustomerCodeUniqueViolation(error)) {
        continue;
      }
      throw error;
    }
  }

  throw new CustomerCodeConflictError();
}
