# Payment Management Architecture

## Overview

Phase 10.1 establishes the Payment Management database schema and domain model for **FinFlow Enterprise**. No HTTP APIs, live payment gateway integrations, or webhooks are implemented in this phase.

## Core Design Principles

1. **Settlement Distinction**: Recording a `Payment` in the database does **not** mean money has been received. Only `SUCCEEDED` (or `PARTIALLY_REFUNDED`) payments with active `PaymentAllocation` records may affect `Invoice.amountPaid`.
2. **Auditability & Immutability**: `PaymentStatusHistory`, `PaymentActivity`, `PaymentRefund`, and reversed `PaymentAllocation` rows are preserved with `ON DELETE RESTRICT`.
3. **Zero Sensitive Card/Credential Storage**: The schema deliberately excludes PAN, CVV, passwords, and bank credentials.
4. **Prisma 7 & Decimal Precision**: All monetary amounts use PostgreSQL `DECIMAL(18, 4)` and `Prisma.Decimal`. No JavaScript floating-point arithmetic is permitted.
5. **Reuses Existing RBAC**: `payments.read`, `payments.create`, and `payments.refund` already exist in [permissions.catalog.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/modules/rbac/permissions.catalog.ts).
