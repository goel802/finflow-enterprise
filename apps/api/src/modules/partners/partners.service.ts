import type { OrganizationContext } from "../../common/types/express.js";
import type { Prisma } from "../../generated/prisma/client.js";
import type {
  PartnerAddressType,
  PartnerStatus,
  PartnerType,
  PartnerVerificationState,
} from "../../generated/prisma/enums.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import { createTenantScope } from "../../infrastructure/database/tenant-scope.js";
import type { CreatePartnerInput } from "./partners.schemas.js";

const PARTNER_CODE_PREFIX = "PTR-";
const PARTNER_CODE_PAD = 6;
const MAX_CODE_GENERATION_ATTEMPTS = 5;

export class PartnerCodeConflictError extends Error {
  public readonly statusCode = 409;

  constructor(
    message = "Unable to allocate a unique partner code after multiple attempts",
  ) {
    super(message);
    this.name = "PartnerCodeConflictError";
  }
}

export interface SafePartnerAddress {
  id: string;
  addressType: PartnerAddressType;
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  state: string | null;
  postalCode: string | null;
  country: string;
  isDefault: boolean;
}

export interface SafePartnerContact {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  designation: string | null;
  isPrimary: boolean;
}

export interface SafePartnerResponse {
  id: string;
  partnerCode: string;
  partnerType: PartnerType;
  firstName: string | null;
  lastName: string | null;
  businessName: string | null;
  email: string | null;
  phone: string | null;
  status: PartnerStatus;
  verificationStatus: PartnerVerificationState;
  onboardingDate: Date | null;
  notes: string | null;
  addresses: SafePartnerAddress[];
  contacts: SafePartnerContact[];
  createdAt: Date;
  updatedAt: Date;
}

export function formatPartnerCode(sequenceNumber: number): string {
  return `${PARTNER_CODE_PREFIX}${String(sequenceNumber).padStart(PARTNER_CODE_PAD, "0")}`;
}

export function parsePartnerCodeSequence(code: string): number {
  if (!code.startsWith(PARTNER_CODE_PREFIX)) {
    return 0;
  }
  const numericPart = code.slice(PARTNER_CODE_PREFIX.length);
  if (!/^\d+$/.test(numericPart)) {
    return 0;
  }
  const parsed = Number.parseInt(numericPart, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 0;
}

function isPartnerCodeUniqueViolation(error: unknown): boolean {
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
    return target.includes("partnerCode");
  }
  return true;
}

async function resolveNextPartnerSequence(
  tx: Prisma.TransactionClient,
  organizationId: string,
): Promise<number> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`partner_code:${organizationId}`}))`;

  const latest = await tx.partner.findFirst({
    where: {
      organizationId,
      partnerCode: { startsWith: PARTNER_CODE_PREFIX },
    },
    orderBy: { partnerCode: "desc" },
    select: { partnerCode: true },
  });

  if (!latest) {
    return 1;
  }
  return parsePartnerCodeSequence(latest.partnerCode) + 1;
}

export interface CreatePartnerDependencies {
  allocatePartnerCode?: (
    tx: Prisma.TransactionClient,
    organizationId: string,
    attemptOffset: number,
  ) => Promise<string>;
}

/**
 * Atomically creates a Partner in PENDING status & PENDING verification state,
 * along with addresses, contacts, initial PartnerVerification, and PARTNER_CREATED activity.
 */
export async function createPartner(
  ctx: OrganizationContext,
  input: CreatePartnerInput,
  deps?: CreatePartnerDependencies,
): Promise<SafePartnerResponse> {
  const tenant = createTenantScope(ctx);
  const onboardingDate = new Date();

  for (let attempt = 0; attempt < MAX_CODE_GENERATION_ATTEMPTS; attempt += 1) {
    try {
      return await prisma.$transaction(async (tx) => {
        const partnerCode = deps?.allocatePartnerCode
          ? await deps.allocatePartnerCode(tx, tenant.organizationId, attempt)
          : formatPartnerCode(
              (await resolveNextPartnerSequence(tx, tenant.organizationId)) +
                attempt,
            );

        const partner = await tx.partner.create({
          data: tenant.createData({
            partnerCode,
            partnerType: input.partnerType,
            firstName:
              input.partnerType === "INDIVIDUAL"
                ? (input.firstName ?? null)
                : null,
            lastName:
              input.partnerType === "INDIVIDUAL"
                ? (input.lastName ?? null)
                : null,
            businessName:
              input.partnerType === "BUSINESS"
                ? (input.businessName ?? null)
                : null,
            email: input.email ?? null,
            phone: input.phone ?? null,
            taxId: input.taxId ?? null,
            registrationNumber:
              input.partnerType === "BUSINESS"
                ? (input.registrationNumber ?? null)
                : null,
            status: "PENDING" as const,
            verificationStatus: "PENDING" as const,
            onboardingDate,
            notes: input.notes ?? null,
            createdBy: ctx.userId,
            updatedBy: ctx.userId,
          }),
          select: {
            id: true,
            partnerCode: true,
            partnerType: true,
            firstName: true,
            lastName: true,
            businessName: true,
            email: true,
            phone: true,
            status: true,
            verificationStatus: true,
            onboardingDate: true,
            notes: true,
            createdAt: true,
            updatedAt: true,
          },
        });

        const addresses: SafePartnerAddress[] = [];
        for (const addr of input.addresses) {
          const createdAddr = await tx.partnerAddress.create({
            data: tenant.createData({
              partnerId: partner.id,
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

        const contacts: SafePartnerContact[] = [];
        for (const contact of input.contacts) {
          const createdContact = await tx.partnerContact.create({
            data: tenant.createData({
              partnerId: partner.id,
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

        await tx.partnerVerification.create({
          data: tenant.createData({
            partnerId: partner.id,
            verificationType:
              partner.partnerType === "INDIVIDUAL"
                ? ("KYC" as const)
                : ("KYB" as const),
            status: "PENDING" as const,
            submittedAt: onboardingDate,
          }),
        });

        const displayName =
          partner.partnerType === "BUSINESS"
            ? (partner.businessName ?? partner.partnerCode)
            : [partner.firstName, partner.lastName].filter(Boolean).join(" ") ||
              partner.partnerCode;

        await tx.partnerActivity.create({
          data: tenant.createData({
            partnerId: partner.id,
            actorUserId: ctx.userId,
            activityType: "PARTNER_CREATED" as const,
            description: `Created ${partner.partnerType.toLowerCase()} partner ${partner.partnerCode} (${displayName}).`,
            metadata: {
              partnerCode: partner.partnerCode,
              partnerType: partner.partnerType,
              addressCount: addresses.length,
              contactCount: contacts.length,
            },
          }),
        });

        return {
          ...partner,
          addresses,
          contacts,
        };
      });
    } catch (error) {
      if (isPartnerCodeUniqueViolation(error)) {
        continue;
      }
      throw error;
    }
  }

  throw new PartnerCodeConflictError();
}
