export interface PasswordResetEmailPayload {
  to: string;
  firstName: string;
  resetUrl: string;
  expiresInMinutes: number;
}

export interface EmailProvider {
  isConfigured(): boolean;
  sendPasswordResetEmail(
    payload: PasswordResetEmailPayload,
  ): Promise<{ delivered: boolean }>;
}

/**
 * Default placeholder email provider used when no SMTP/transactional provider
 * is configured. Never logs reset URLs or raw tokens and never claims delivery.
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
}

export const defaultEmailProvider: EmailProvider =
  new UnconfiguredEmailProvider();
