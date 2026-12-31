import { randomUUID } from "node:crypto";
import type { PayoutFailureCategory } from "../../generated/prisma/enums.js";

export interface PayoutExecutionRequest {
  organizationId: string;
  payoutId: string;
  payoutReference: string;
  requestReference: string;
  currency: string;
  netAmount: string;
  simulateOutcome?: "SUCCESS" | "RETRYABLE_FAILURE" | "NON_RETRYABLE_FAILURE";
  simulateFailureCategory?: PayoutFailureCategory;
}

export interface PayoutExecutionResult {
  providerName: string;
  isSimulated: true;
  success: boolean;
  providerReference: string | null;
  responseCode: string;
  sanitizedMessage: string;
  failureCategory?: PayoutFailureCategory;
  retryable?: boolean;
}

export interface PayoutProviderAdapter {
  readonly providerName: string;
  executePayout(req: PayoutExecutionRequest): Promise<PayoutExecutionResult>;
}

/**
 * Deterministic sandbox/mock payout provider adapter.
 * Never contacts an external bank or payment gateway and never transfers real money.
 */
export class SandboxPayoutProviderAdapter implements PayoutProviderAdapter {
  public readonly providerName = "SANDBOX_MOCK_PROVIDER";

  async executePayout(
    req: PayoutExecutionRequest,
  ): Promise<PayoutExecutionResult> {
    const mode = req.simulateOutcome ?? "SUCCESS";

    if (mode === "RETRYABLE_FAILURE") {
      return {
        providerName: this.providerName,
        isSimulated: true,
        success: false,
        providerReference: null,
        responseCode: "SANDBOX_TIMEOUT",
        sanitizedMessage:
          "Simulated provider timeout; payout may be safely retried",
        failureCategory: req.simulateFailureCategory ?? "TIMEOUT",
        retryable: true,
      };
    }

    if (mode === "NON_RETRYABLE_FAILURE") {
      return {
        providerName: this.providerName,
        isSimulated: true,
        success: false,
        providerReference: null,
        responseCode: "SANDBOX_INVALID_BENEFICIARY",
        sanitizedMessage:
          "Simulated beneficiary validation failure; non-retryable",
        failureCategory: req.simulateFailureCategory ?? "BANK_VALIDATION",
        retryable: false,
      };
    }

    return {
      providerName: this.providerName,
      isSimulated: true,
      success: true,
      providerReference: `SBX-${randomUUID().slice(0, 12).toUpperCase()}`,
      responseCode: "SANDBOX_OK",
      sanitizedMessage: "Simulated payout execution succeeded (sandbox mode)",
    };
  }
}

export const defaultPayoutProviderAdapter: PayoutProviderAdapter =
  new SandboxPayoutProviderAdapter();
