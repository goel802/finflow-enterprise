import pino from "pino";

export type SecurityAuditEventType =
  | "REGISTER_SUCCESS"
  | "REGISTER_FAILURE"
  | "LOGIN_SUCCESS"
  | "LOGIN_FAILURE"
  | "LOGOUT"
  | "PASSWORD_CHANGE"
  | "PASSWORD_RESET_REQUESTED"
  | "PASSWORD_RESET_COMPLETED"
  | "SESSION_REVOKED"
  | "REFRESH_TOKEN_REUSE_DETECTED"
  | "ROLE_CREATED"
  | "ROLE_UPDATED"
  | "ROLE_DELETED"
  | "ROLE_PERMISSIONS_UPDATED"
  | "PERMISSION_DENIED"
  | "ORGANIZATION_CREATED"
  | "ORGANIZATION_UPDATED"
  | "MEMBER_SUSPENDED"
  | "MEMBER_REACTIVATED"
  | "MEMBER_REMOVED"
  | "OWNER_PROTECTION_BLOCKED"
  | "INVITATION_CREATED"
  | "INVITATION_SENT"
  | "INVITATION_RESENT"
  | "INVITATION_ACCEPTED"
  | "INVITATION_REVOKED"
  | "MEMBER_ROLE_ASSIGNED"
  | "MEMBER_ROLE_REMOVED"
  | "OWNER_ROLE_CHANGE_BLOCKED"
  | "CUSTOMER_CREATED"
  | "CUSTOMER_UPDATED"
  | "CUSTOMER_STATUS_CHANGED"
  | "CUSTOMER_ARCHIVED"
  | "PARTNER_CREATED"
  | "PARTNER_UPDATED"
  | "PARTNER_STATUS_CHANGED"
  | "PARTNER_ARCHIVED"
  | "PARTNER_DOCUMENT_VERIFIED"
  | "PARTNER_DOCUMENT_REJECTED"
  | "PARTNER_VERIFICATION_APPROVED"
  | "PARTNER_VERIFICATION_REJECTED"
  | "PARTNER_BANK_ACCOUNT_VERIFIED"
  | "PARTNER_BANK_ACCOUNT_REJECTED"
  | "PARTNER_BANK_ACCOUNT_DEACTIVATED"
  | "COMMISSION_PLAN_CREATED"
  | "COMMISSION_PLAN_UPDATED"
  | "COMMISSION_PLAN_STATUS_CHANGED"
  | "COMMISSION_PLAN_ARCHIVED"
  | "COMMISSION_RULE_CREATED"
  | "COMMISSION_RULE_UPDATED"
  | "COMMISSION_RULE_STATUS_CHANGED"
  | "COMMISSION_RULE_ARCHIVED"
  | "COMMISSION_CALCULATED"
  | "COMMISSION_REVIEWED"
  | "COMMISSION_APPROVED"
  | "COMMISSION_REJECTED"
  | "COMMISSION_HELD"
  | "COMMISSION_HOLD_RELEASED"
  | "COMMISSION_ADJUSTMENT_REQUESTED"
  | "COMMISSION_ADJUSTMENT_APPROVED"
  | "COMMISSION_ADJUSTMENT_REJECTED"
  | "PAYOUT_BATCH_CREATED"
  | "PAYOUT_BATCH_UPDATED"
  | "PAYOUT_BATCH_CANCELLED"
  | "PAYOUT_UPDATED"
  | "PAYOUT_CANCELLED"
  | "PAYOUT_BATCH_SUBMITTED"
  | "PAYOUT_BATCH_APPROVED"
  | "PAYOUT_BATCH_REJECTED"
  | "PAYOUT_PROCESSING_STARTED"
  | "PAYOUT_COMPLETED"
  | "PAYOUT_FAILED"
  | "PAYOUT_RETRIED"
  | "PAYOUT_BATCH_PROCESSED"
  | "PAYOUT_RECONCILIATION_CREATED"
  | "PAYOUT_RECONCILIATION_REVIEWED"
  | "PAYOUT_RECONCILIATION_RESOLVED"
  | "INVOICE_CREATED"
  | "INVOICE_UPDATED"
  | "INVOICE_DELETED"
  | "INVOICE_SUBMITTED"
  | "INVOICE_APPROVED"
  | "INVOICE_REJECTED"
  | "INVOICE_RESUBMITTED"
  | "INVOICE_ISSUED"
  | "INVOICE_DOCUMENT_GENERATED"
  | "INVOICE_DOCUMENT_DOWNLOADED"
  | "PAYMENT_CREATED"
  | "PAYMENT_UPDATED"
  | "PAYMENT_ALLOCATED"
  | "PAYMENT_REFUND_REQUESTED"
  | "PAYMENT_ALLOCATION_REVERSED"
  | "PAYMENT_PROCESSING_STARTED"
  | "PAYMENT_SUCCEEDED"
  | "PAYMENT_FAILED"
  | "PAYMENT_CANCELLED"
  | "PAYMENT_REFUND_PROCESSING_STARTED"
  | "PAYMENT_REFUND_SUCCEEDED"
  | "PAYMENT_REFUND_FAILED"
  | "PAYMENT_REFUND_CANCELLED";

export interface SecurityAuditRecord {
  eventType: SecurityAuditEventType;
  userId: string | null;
  organizationId?: string | null;
  action?: string | null;
  resource?: string | null;
  timestamp: string;
  requestId: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  outcome: "success" | "failure" | "warning";
}

export interface SecurityAuditLogger {
  record(
    event: Omit<SecurityAuditRecord, "timestamp">,
  ): void;
}

const defaultPinoAuditLogger = pino({
  name: "finflow-security-audit",
  redact: [
    "password",
    "passwordHash",
    "token",
    "refreshToken",
    "accessToken",
    "authorization",
  ],
});

export class PinoSecurityAuditLogger implements SecurityAuditLogger {
  record(event: Omit<SecurityAuditRecord, "timestamp">): void {
    try {
      const payload: SecurityAuditRecord = {
        ...event,
        timestamp: new Date().toISOString(),
      };
      if (event.outcome === "warning") {
        defaultPinoAuditLogger.warn(payload, `security_audit:${event.eventType}`);
      } else {
        defaultPinoAuditLogger.info(payload, `security_audit:${event.eventType}`);
      }
    } catch {
      // Audit logging failures must never corrupt or block authentication operations
    }
  }
}

export const defaultSecurityAuditLogger: SecurityAuditLogger =
  new PinoSecurityAuditLogger();
