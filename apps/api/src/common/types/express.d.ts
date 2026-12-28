import "express";

export interface AuthenticatedIdentity {
  userId: string;
  tokenId: string;
  issuedAt: number;
  expiresAt: number;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthenticatedIdentity;
    }
  }
}
