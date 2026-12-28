import type { RequestHandler } from "express";
import { z } from "zod";
import type {
  MembershipStatus,
  OrganizationStatus,
} from "../generated/prisma/enums.js";
import { prisma } from "../infrastructure/database/prisma.js";

export const ORGANIZATION_ID_HEADER = "X-Organization-Id";

const organizationIdSchema = z
  .string()
  .trim()
  .min(1, "Organization ID is required")
  .max(64, "Invalid organization identifier")
  .regex(/^[a-zA-Z0-9_-]+$/, "Invalid organization identifier");

export interface MembershipLookupResult {
  id: string;
  userId: string;
  organizationId: string;
  status: MembershipStatus;
  organization: {
    id: string;
    status: OrganizationStatus;
  };
}

export interface OrganizationContextRepository {
  findMembership(
    userId: string,
    organizationId: string,
  ): Promise<MembershipLookupResult | null>;
}

export const prismaOrganizationContextRepository: OrganizationContextRepository =
  {
    async findMembership(
      userId: string,
      organizationId: string,
    ): Promise<MembershipLookupResult | null> {
      return prisma.organizationMembership.findUnique({
        where: {
          userId_organizationId: {
            userId,
            organizationId,
          },
        },
        select: {
          id: true,
          userId: true,
          organizationId: true,
          status: true,
          organization: {
            select: {
              id: true,
              status: true,
            },
          },
        },
      });
    },
  };

/**
 * Resolves and validates the active organization context for an authenticated request
 * using the `X-Organization-Id` header. Never derives organization identity from req.body.
 * Rejects missing/malformed headers (400), unauthenticated requests (401), and
 * missing, inactive, or suspended memberships/organizations (403) without leaking existence.
 */
export function createOrganizationContextMiddleware(
  repository: OrganizationContextRepository = prismaOrganizationContextRepository,
): RequestHandler {
  return async (req, res, next) => {
    const userId = req.auth?.userId;
    if (!userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
      return;
    }

    const rawHeader = req.get(ORGANIZATION_ID_HEADER);
    if (!rawHeader || rawHeader.trim().length === 0) {
      res.status(400).json({
        success: false,
        message: `Missing required ${ORGANIZATION_ID_HEADER} header`,
      });
      return;
    }

    const parsedId = organizationIdSchema.safeParse(rawHeader);
    if (!parsedId.success) {
      res.status(400).json({
        success: false,
        message: `Invalid ${ORGANIZATION_ID_HEADER} header`,
      });
      return;
    }

    try {
      const membership = await repository.findMembership(
        userId,
        parsedId.data,
      );

      if (
        !membership ||
        membership.status !== "ACTIVE" ||
        membership.organization.status !== "ACTIVE"
      ) {
        res.status(403).json({
          success: false,
          message: "Access to the requested organization is denied",
        });
        return;
      }

      req.organization = {
        userId,
        organizationId: membership.organization.id,
        membershipId: membership.id,
        organizationStatus: membership.organization.status,
        membershipStatus: membership.status,
      };

      next();
    } catch (error) {
      next(error);
    }
  };
}

export const resolveOrganizationContext: RequestHandler =
  createOrganizationContextMiddleware();
