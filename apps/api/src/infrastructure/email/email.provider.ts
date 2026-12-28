export interface PasswordResetEmailPayload {
  to: string;
  firstName: string;
  resetUrl: string;
  expiresInMinutes: number;
}

export interface OrganizationInvitationEmailPayload {
  to: string;
  organizationName: string;
  inviterName: string;
  invitationUrl: string;
  expiresInDays: number;
  message?: string | null;
}

export interface EmailProvider {
  isConfigured(): boolean;
  sendPasswordResetEmail(
    payload: PasswordResetEmailPayload,
  ): Promise<{ delivered: boolean }>;
  sendOrganizationInvitationEmail(
    payload: OrganizationInvitationEmailPayload,
  ): Promise<{ delivered: boolean }>;
}

/**
 * Default placeholder email provider used when no SMTP/transactional provider
 * is configured. Never logs reset/invitation URLs or raw tokens and never claims delivery.
 */
export class UnconfiguredEmailProvider implements EmailProvider {
  isConfigured(): boolean {
    return false;
  }

  async sendPasswordResetEmail(
    _payload: PasswordResetEmailPayload,
  ): Promise<{ delivered: boolean }> {
    return { delivered: false };
  }

  async sendOrganizationInvitationEmail(
    _payload: OrganizationInvitationEmailPayload,
  ): Promise<{ delivered: boolean }> {
    return { delivered: false };
  }
}

export const defaultEmailProvider: EmailProvider =
  new UnconfiguredEmailProvider();
