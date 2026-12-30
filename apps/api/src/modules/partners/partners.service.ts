import type { OrganizationContext } from "../../common/types/express.js";
import type { Prisma } from "../../generated/prisma/client.js";
import type {
  PartnerActivityType,
  PartnerAddressType,
  PartnerDocumentType,
  PartnerStatus,
  PartnerType,
  PartnerVerificationState,
  PartnerVerificationType,
} from "../../generated/prisma/enums.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import {
  TenantResourceNotFoundError,
  createTenantScope,
} from "../../infrastructure/database/tenant-scope.js";
import type {
  CreatePartnerInput,
  ListPartnersQuery,
  UpdatePartnerInput,
  UpdatePartnerStatusInput,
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

export class PartnerValidationError extends Error {
  public readonly statusCode = 400;

  constructor(message: string) {
    super(message);
    this.name = "PartnerValidationError";
  }
}

export class PartnerConflictError extends Error {
  public readonly statusCode = 409;

  constructor(message: string) {
    super(message);
    this.name = "PartnerConflictError";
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

export interface SafePartnerActorSummary {
  id: string;
  firstName: string;
  lastName: string;
}

export interface PartnerAddressDetail extends SafePartnerAddress {
  createdAt: Date;
  updatedAt: Date;
}

export interface PartnerContactDetail extends SafePartnerContact {
  createdAt: Date;
  updatedAt: Date;
}

export interface PartnerVerificationHistoryItem {
  id: string;
  verificationType: PartnerVerificationType;
  status: PartnerVerificationState;
  submittedAt: Date;
  reviewedAt: Date | null;
  rejectionReason: string | null;
  remarks: string | null;
  reviewer: SafePartnerActorSummary | null;
}

export interface PartnerDocumentMetadataItem {
  id: string;
  documentType: PartnerDocumentType;
  name: string;
  mimeType: string;
  fileSize: number;
  verificationStatus: PartnerVerificationState;
  verifiedAt: Date | null;
  rejectionReason: string | null;
  createdAt: Date;
}

export interface PartnerRecentActivityItem {
  id: string;
  activityType: PartnerActivityType;
  description: string;
  actor: SafePartnerActorSummary | null;
  createdAt: Date;
}

export interface PartnerDetailsResponse {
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
  createdBy: SafePartnerActorSummary | null;
  updatedBy: SafePartnerActorSummary | null;
  addresses: PartnerAddressDetail[];
  contacts: PartnerContactDetail[];
  verifications: PartnerVerificationHistoryItem[];
  documents: PartnerDocumentMetadataItem[];
  recentActivities: PartnerRecentActivityItem[];
  createdAt: Date;
  updatedAt: Date;
}

export interface GetPartnerDetailsDependencies {
  findPartner?: (args: Prisma.PartnerFindFirstArgs) => Promise<unknown>;
}

const RECENT_PARTNER_ACTIVITIES_LIMIT = 10;
const RELATED_PARTNER_RECORDS_LIMIT = 50;

/**
 * Retrieves a single non-archived, non-deleted partner strictly scoped to the
 * validated OrganizationContext, excluding banking data, storage keys, taxId, and activity metadata.
 */
export async function getPartnerById(
  ctx: OrganizationContext,
  partnerId: string,
  deps?: GetPartnerDetailsDependencies,
): Promise<PartnerDetailsResponse> {
  const tenant = createTenantScope(ctx);

  const queryArgs = {
    where: tenant.where({
      id: partnerId,
      deletedAt: null,
      status: { not: "ARCHIVED" as const },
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
      createdByUser: {
        select: { id: true, firstName: true, lastName: true },
      },
      updatedByUser: {
        select: { id: true, firstName: true, lastName: true },
      },
      addresses: {
        where: { organizationId: tenant.organizationId },
        orderBy: [
          { isDefault: "desc" as const },
          { addressType: "asc" as const },
          { createdAt: "asc" as const },
          { id: "asc" as const },
        ],
        take: RELATED_PARTNER_RECORDS_LIMIT,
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
          createdAt: true,
          updatedAt: true,
        },
      },
      contacts: {
        where: { organizationId: tenant.organizationId },
        orderBy: [
          { isPrimary: "desc" as const },
          { createdAt: "asc" as const },
          { id: "asc" as const },
        ],
        take: RELATED_PARTNER_RECORDS_LIMIT,
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          phone: true,
          designation: true,
          isPrimary: true,
          createdAt: true,
          updatedAt: true,
        },
      },
      verifications: {
        where: { organizationId: tenant.organizationId },
        orderBy: [
          { submittedAt: "desc" as const },
          { createdAt: "desc" as const },
          { id: "desc" as const },
        ],
        take: RELATED_PARTNER_RECORDS_LIMIT,
        select: {
          id: true,
          verificationType: true,
          status: true,
          submittedAt: true,
          reviewedAt: true,
          rejectionReason: true,
          remarks: true,
          reviewedByUser: {
            select: { id: true, firstName: true, lastName: true },
          },
        },
      },
      documents: {
        where: { organizationId: tenant.organizationId, deletedAt: null },
        orderBy: [{ createdAt: "desc" as const }, { id: "desc" as const }],
        take: RELATED_PARTNER_RECORDS_LIMIT,
        select: {
          id: true,
          documentType: true,
          documentName: true,
          mimeType: true,
          fileSize: true,
          verificationStatus: true,
          verifiedAt: true,
          rejectionReason: true,
          createdAt: true,
        },
      },
      activities: {
        where: { organizationId: tenant.organizationId },
        orderBy: [{ createdAt: "desc" as const }, { id: "desc" as const }],
        take: RECENT_PARTNER_ACTIVITIES_LIMIT,
        select: {
          id: true,
          activityType: true,
          description: true,
          createdAt: true,
          actorUser: {
            select: { id: true, firstName: true, lastName: true },
          },
        },
      },
    },
  } satisfies Prisma.PartnerFindFirstArgs;

  const partner = deps?.findPartner
    ? ((await deps.findPartner(queryArgs)) as Awaited<
        ReturnType<typeof prisma.partner.findFirst<typeof queryArgs>>
      >)
    : await prisma.partner.findFirst(queryArgs);

  if (!partner) {
    throw new TenantResourceNotFoundError("Partner not found");
  }

  return {
    id: partner.id,
    partnerCode: partner.partnerCode,
    partnerType: partner.partnerType,
    firstName: partner.firstName,
    lastName: partner.lastName,
    businessName: partner.businessName,
    email: partner.email,
    phone: partner.phone,
    status: partner.status,
    verificationStatus: partner.verificationStatus,
    onboardingDate: partner.onboardingDate,
    notes: partner.notes,
    createdBy: partner.createdByUser,
    updatedBy: partner.updatedByUser,
    addresses: partner.addresses,
    contacts: partner.contacts,
    verifications: partner.verifications.map((v) => ({
      id: v.id,
      verificationType: v.verificationType,
      status: v.status,
      submittedAt: v.submittedAt,
      reviewedAt: v.reviewedAt,
      rejectionReason: v.rejectionReason,
      remarks: v.remarks,
      reviewer: v.reviewedByUser,
    })),
    documents: partner.documents.map((d) => ({
      id: d.id,
      documentType: d.documentType,
      name: d.documentName,
      mimeType: d.mimeType,
      fileSize: d.fileSize,
      verificationStatus: d.verificationStatus,
      verifiedAt: d.verifiedAt,
      rejectionReason: d.rejectionReason,
      createdAt: d.createdAt,
    })),
    recentActivities: partner.activities.map((a) => ({
      id: a.id,
      activityType: a.activityType,
      description: a.description,
      actor: a.actorUser,
      createdAt: a.createdAt,
    })),
    createdAt: partner.createdAt,
    updatedAt: partner.updatedAt,
  };
}

export interface PartnerMutationDependencies {
  beforeActivityWrite?: (tx: Prisma.TransactionClient) => Promise<void>;
}

export interface PartnerStatusUpdateResult {
  partner: PartnerListItem;
  changed: boolean;
}

export interface ArchivePartnerResult {
  id: string;
  partnerCode: string;
  status: PartnerStatus;
  deletedAt: Date;
  alreadyArchived: boolean;
}

const ALLOWED_PARTNER_STATUS_TRANSITIONS: Record<
  PartnerStatus,
  readonly PartnerStatus[]
> = {
  DRAFT: ["ACTIVE", "INACTIVE", "SUSPENDED"],
  PENDING: ["ACTIVE", "INACTIVE", "SUSPENDED"],
  ACTIVE: ["INACTIVE", "SUSPENDED"],
  INACTIVE: ["ACTIVE", "SUSPENDED"],
  SUSPENDED: ["ACTIVE", "INACTIVE"],
  ARCHIVED: [],
};

/**
 * Updates allowed profile fields on a non-archived partner atomically and records
 * a PARTNER_UPDATED activity without storing sensitive values in metadata.
 */
export async function updatePartner(
  ctx: OrganizationContext,
  partnerId: string,
  input: UpdatePartnerInput,
  deps?: PartnerMutationDependencies,
): Promise<PartnerListItem & { notes: string | null }> {
  const tenant = createTenantScope(ctx);

  return prisma.$transaction(async (tx) => {
    const existing = await tx.partner.findFirst({
      where: tenant.where({ id: partnerId }),
      select: {
        id: true,
        partnerCode: true,
        partnerType: true,
        firstName: true,
        lastName: true,
        businessName: true,
        status: true,
        deletedAt: true,
      },
    });

    if (!existing) {
      throw new TenantResourceNotFoundError("Partner not found");
    }

    if (existing.status === "ARCHIVED" || existing.deletedAt !== null) {
      throw new PartnerConflictError("Archived partners cannot be updated");
    }

    const nextFirstName =
      input.firstName !== undefined ? input.firstName : existing.firstName;
    const nextLastName =
      input.lastName !== undefined ? input.lastName : existing.lastName;
    const nextBusinessName =
      input.businessName !== undefined
        ? input.businessName
        : existing.businessName;

    if (existing.partnerType === "INDIVIDUAL") {
      if (!nextFirstName || nextFirstName.trim().length === 0) {
        throw new PartnerValidationError(
          "firstName is required for INDIVIDUAL partners",
        );
      }
      if (!nextLastName || nextLastName.trim().length === 0) {
        throw new PartnerValidationError(
          "lastName is required for INDIVIDUAL partners",
        );
      }
    }

    if (existing.partnerType === "BUSINESS") {
      if (!nextBusinessName || nextBusinessName.trim().length === 0) {
        throw new PartnerValidationError(
          "businessName is required for BUSINESS partners",
        );
      }
    }

    const updateData: Prisma.PartnerUpdateInput = {
      updatedByUser: { connect: { id: ctx.userId } },
    };
    const changedFields: string[] = [];

    if (input.firstName !== undefined) {
      updateData.firstName = input.firstName;
      changedFields.push("firstName");
    }
    if (input.lastName !== undefined) {
      updateData.lastName = input.lastName;
      changedFields.push("lastName");
    }
    if (input.businessName !== undefined) {
      updateData.businessName = input.businessName;
      changedFields.push("businessName");
    }
    if (input.email !== undefined) {
      updateData.email = input.email;
      changedFields.push("email");
    }
    if (input.phone !== undefined) {
      updateData.phone = input.phone;
      changedFields.push("phone");
    }
    if (input.taxId !== undefined) {
      updateData.taxId = input.taxId;
      changedFields.push("taxId");
    }
    if (input.registrationNumber !== undefined) {
      updateData.registrationNumber = input.registrationNumber;
      changedFields.push("registrationNumber");
    }
    if (input.notes !== undefined) {
      updateData.notes = input.notes;
      changedFields.push("notes");
    }

    const updated = await tx.partner.update({
      where: {
        id_organizationId: {
          id: existing.id,
          organizationId: tenant.organizationId,
        },
      },
      data: updateData,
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

    if (deps?.beforeActivityWrite) {
      await deps.beforeActivityWrite(tx);
    }

    await tx.partnerActivity.create({
      data: tenant.createData({
        partnerId: updated.id,
        actorUserId: ctx.userId,
        activityType: "PARTNER_UPDATED" as const,
        description: `Updated partner ${updated.partnerCode} (${changedFields.join(", ")}).`,
        metadata: { changedFields },
      }),
    });

    return updated;
  });
}

/**
 * Transitions a non-archived partner's operational status atomically under an
 * advisory lock. Requires verificationStatus === "VERIFIED" to transition to ACTIVE.
 */
export async function updatePartnerStatus(
  ctx: OrganizationContext,
  partnerId: string,
  input: UpdatePartnerStatusInput,
  deps?: PartnerMutationDependencies,
): Promise<PartnerStatusUpdateResult> {
  const tenant = createTenantScope(ctx);

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`partner_status:${partnerId}`}))`;

    const existing = await tx.partner.findFirst({
      where: tenant.where({ id: partnerId }),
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
        deletedAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!existing) {
      throw new TenantResourceNotFoundError("Partner not found");
    }

    if (existing.status === "ARCHIVED" || existing.deletedAt !== null) {
      throw new PartnerConflictError(
        "Archived partners cannot change status via this endpoint",
      );
    }

    if (existing.status === input.status) {
      const { deletedAt: _ignored, ...safePartner } = existing;
      void _ignored;
      return {
        partner: safePartner,
        changed: false,
      };
    }

    const allowedTargets = ALLOWED_PARTNER_STATUS_TRANSITIONS[existing.status];
    if (!allowedTargets.includes(input.status)) {
      throw new PartnerConflictError(
        `Invalid partner status transition from ${existing.status} to ${input.status}`,
      );
    }

    if (
      input.status === "ACTIVE" &&
      existing.verificationStatus !== "VERIFIED"
    ) {
      throw new PartnerConflictError(
        "Partner must be VERIFIED before transitioning to ACTIVE",
      );
    }

    const updated = await tx.partner.update({
      where: {
        id_organizationId: {
          id: existing.id,
          organizationId: tenant.organizationId,
        },
      },
      data: {
        status: input.status,
        updatedBy: ctx.userId,
      },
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
    });

    if (deps?.beforeActivityWrite) {
      await deps.beforeActivityWrite(tx);
    }

    await tx.partnerActivity.create({
      data: tenant.createData({
        partnerId: updated.id,
        actorUserId: ctx.userId,
        activityType: "PARTNER_STATUS_CHANGED" as const,
        description: `Changed partner ${updated.partnerCode} status from ${existing.status} to ${updated.status}.`,
        metadata: {
          previousStatus: existing.status,
          nextStatus: updated.status,
        },
      }),
    });

    return {
      partner: updated,
      changed: true,
    };
  });
}

/**
 * Soft-archives a partner idempotently without physically deleting the partner,
 * related records, or financial history.
 */
export async function archivePartner(
  ctx: OrganizationContext,
  partnerId: string,
  deps?: PartnerMutationDependencies,
): Promise<ArchivePartnerResult> {
  const tenant = createTenantScope(ctx);

  return prisma.$transaction(async (tx) => {
    const existing = await tx.partner.findFirst({
      where: tenant.where({ id: partnerId }),
      select: {
        id: true,
        partnerCode: true,
        status: true,
        deletedAt: true,
      },
    });

    if (!existing) {
      throw new TenantResourceNotFoundError("Partner not found");
    }

    if (existing.status === "ARCHIVED" && existing.deletedAt !== null) {
      return {
        id: existing.id,
        partnerCode: existing.partnerCode,
        status: existing.status,
        deletedAt: existing.deletedAt,
        alreadyArchived: true,
      };
    }

    const archivedAt = existing.deletedAt ?? new Date();
    const updated = await tx.partner.update({
      where: {
        id_organizationId: {
          id: existing.id,
          organizationId: tenant.organizationId,
        },
      },
      data: {
        status: "ARCHIVED",
        deletedAt: archivedAt,
        updatedBy: ctx.userId,
      },
      select: {
        id: true,
        partnerCode: true,
        status: true,
        deletedAt: true,
      },
    });

    if (deps?.beforeActivityWrite) {
      await deps.beforeActivityWrite(tx);
    }

    await tx.partnerActivity.create({
      data: tenant.createData({
        partnerId: updated.id,
        actorUserId: ctx.userId,
        activityType: "PARTNER_ARCHIVED" as const,
        description: `Archived partner ${updated.partnerCode}.`,
        metadata: {
          previousStatus: existing.status,
          nextStatus: "ARCHIVED",
        },
      }),
    });

    return {
      id: updated.id,
      partnerCode: updated.partnerCode,
      status: updated.status,
      deletedAt: updated.deletedAt ?? archivedAt,
      alreadyArchived: false,
    };
  });
}
