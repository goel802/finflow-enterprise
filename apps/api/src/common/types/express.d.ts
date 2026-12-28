import "express";
import type {
  MembershipStatus,
  OrganizationStatus,
} from "../../generated/prisma/enums.js";

export interface AuthenticatedIdentity {
  userId: string;
  tokenId: string;
  issuedAt: number;
  expiresAt: number;
}

export interface OrganizationContext {
  userId: string;
  organizationId: string;
  membershipId: string;
  organizationStatus: OrganizationStatus;
  membershipStatus: MembershipStatus;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthenticatedIdentity;
      organization?: OrganizationContext;
      permissions?: ReadonlySet<string>;
    }
  }
}
