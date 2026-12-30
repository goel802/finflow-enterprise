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
import type {
  CreatePartnerInput,
  ListPartnersQuery,
} from "./partners.schemas.js";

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

export interface PartnerListItem {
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
  createdAt: Date;
  updatedAt: Date;
}

export interface PartnerPaginationMetadata {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface ListPartnersResult {
  partners: PartnerListItem[];
  pagination: PartnerPaginationMetadata;
}

function buildPartnerOrderBy(
  sortBy: ListPartnersQuery["sortBy"],
  sortOrder: ListPartnersQuery["sortOrder"],
): Prisma.PartnerOrderByWithRelationInput[] {
  const tieBreaker: Prisma.PartnerOrderByWithRelationInput = { id: "asc" };

  switch (sortBy) {
    case "updatedAt":
      return [{ updatedAt: sortOrder }, tieBreaker];
    case "partnerCode":
      return [{ partnerCode: sortOrder }, tieBreaker];
    case "firstName":
      return [{ firstName: sortOrder }, tieBreaker];
    case "lastName":
      return [{ lastName: sortOrder }, tieBreaker];
    case "businessName":
      return [{ businessName: sortOrder }, tieBreaker];
    case "status":
      return [{ status: sortOrder }, tieBreaker];
    case "verificationStatus":
      return [{ verificationStatus: sortOrder }, tieBreaker];
    case "createdAt":
    default:
      return [{ createdAt: sortOrder }, tieBreaker];
  }
}

/**
 * Lists partners strictly scoped to the validated OrganizationContext with
 * database-level search (including multi-token full-name matching), filtering,
 * deterministic sorting, and pagination.
 */
export async function listPartners(
  ctx: OrganizationContext,
  query: ListPartnersQuery,
): Promise<ListPartnersResult> {
  const tenant = createTenantScope(ctx);
  const andConditions: Prisma.PartnerWhereInput[] = [];

  if (query.status === "ARCHIVED") {
    andConditions.push({ status: "ARCHIVED" });
  } else if (query.status) {
    andConditions.push({ status: query.status, deletedAt: null });
  } else {
    andConditions.push({ status: { not: "ARCHIVED" }, deletedAt: null });
  }

  if (query.partnerType) {
    andConditions.push({ partnerType: query.partnerType });
  }

  if (query.verificationStatus) {
    andConditions.push({ verificationStatus: query.verificationStatus });
  }

  if (query.startDate || query.endDate) {
    const createdAtFilter: Prisma.DateTimeFilter = {};
    if (query.startDate) {
      createdAtFilter.gte = query.startDate;
    }
    if (query.endDate) {
      createdAtFilter.lte = query.endDate;
    }
    andConditions.push({ createdAt: createdAtFilter });
  }

  if (query.search) {
    const term = query.search;
    const searchOr: Prisma.PartnerWhereInput[] = [
      { partnerCode: { contains: term, mode: "insensitive" } },
      { firstName: { contains: term, mode: "insensitive" } },
      { lastName: { contains: term, mode: "insensitive" } },
      { businessName: { contains: term, mode: "insensitive" } },
      { email: { contains: term, mode: "insensitive" } },
      { phone: { contains: term, mode: "insensitive" } },
    ];

    const nameTokens = term.split(/\s+/).filter((t) => t.length > 0);
    if (nameTokens.length > 1) {
      searchOr.push({
        AND: nameTokens.map((token) => ({
          OR: [
            { firstName: { contains: token, mode: "insensitive" } },
            { lastName: { contains: token, mode: "insensitive" } },
          ],
        })),
      });
    }

    andConditions.push({ OR: searchOr });
  }

  const where: Prisma.PartnerWhereInput = tenant.where(
    andConditions.length > 0 ? { AND: andConditions } : {},
  );

  const skip = (query.page - 1) * query.limit;
  const orderBy = buildPartnerOrderBy(query.sortBy, query.sortOrder);

  const [totalItems, partners] = await Promise.all([
    prisma.partner.count({ where }),
    prisma.partner.findMany({
      where,
      skip,
      take: query.limit,
      orderBy,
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
        createdAt: true,
        updatedAt: true,
      },
    }),
  ]);

  const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / query.limit);

  return {
    partners,
    pagination: {
      page: query.page,
      limit: query.limit,
      totalItems,
      totalPages,
      hasNextPage: query.page < totalPages,
      hasPreviousPage: query.page > 1 && totalItems > 0,
    },
  };
}
