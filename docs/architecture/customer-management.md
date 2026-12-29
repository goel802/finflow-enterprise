# Customer Management Architecture

## 1. Overview

The Customer Management module (`apps/api/src/modules/customers/`) provides multi-tenant B2B and B2C customer lifecycle management for FinFlow Enterprise, including customer profiles (`INDIVIDUAL` and `BUSINESS`), multiple addresses, multiple contact persons, status transitions, soft-delete archival, and a business activity timeline.

## 2. Component Responsibilities

- **Routing (`customers.routes.ts`)**: Mounts all 16 endpoints under `/api/v1/customers` and enforces the mandatory middleware pipeline (`authenticate` -> `resolveOrganizationContext` -> `requirePermission(...)`).
- **Controllers (`customers.controller.ts`, `customer-subresources.controller.ts`, `customer-activities.controller.ts`)**: Parse and validate HTTP params, query strings, and JSON bodies using Zod `.strict()` schemas, invoke domain services with `OrganizationContext`, record non-sensitive security audit events on mutations, and return standardized JSON responses.
- **Validation (`customers.schemas.ts`, `customer.validation.ts`)**: Enforces input shapes, email normalization, phone formatting, customer-type invariants (`INDIVIDUAL` requires `firstName` and `lastName`; `BUSINESS` requires `businessName`), single primary contact, and single default address per type.
- **Services (`customers.service.ts`, `customer-subresources.service.ts`, `customer-activities.service.ts`)**: Execute all business rules, tenant scoping (`createTenantScope`), atomic Prisma transactions, advisory-locked concurrency controls, and `CustomerActivity` recording.

## 3. API Request & RBAC Flow

```mermaid
flowchart LR
    Client["Client Request"] --> Auth["authenticate (JWT)"]
    Auth -->|401| RejectAuth["401 Authentication required"]
    Auth -->|Valid User| OrgCtx["resolveOrganizationContext (X-Organization-Id)"]
    OrgCtx -->|400 / 403| RejectOrg["400/403 Invalid or Inactive Org/Membership"]
    OrgCtx -->|Active Context| RBAC["requirePermission('customers.*')"]
    RBAC -->|403 + PERMISSION_DENIED| RejectRBAC["403 Insufficient permissions"]
    RBAC -->|Authorized| Controller["Zod Validation & Controller"]
    Controller -->|400| RejectVal["400 Validation Error"]
    Controller -->|Valid| Service["Customer Service ($transaction)"]
    Service --> DB[("PostgreSQL (Prisma 7 + AdapterPg)")]
```

## 4. Customer Creation Transaction Flow

```mermaid
sequenceDiagram
    participant C as Controller
    participant S as createCustomer
    participant DB as PostgreSQL ($transaction)

    C->>S: createCustomer(ctx, input)
    loop Up to 5 attempts on P2002
        S->>DB: BEGIN TRANSACTION
        S->>DB: pg_advisory_xact_lock('customer_code:' + orgId)
        S->>DB: SELECT MAX(customerCode) WHERE organizationId = orgId
        S->>DB: INSERT INTO customers (CUS-XXXXXX, orgId, createdBy)
        S->>DB: INSERT INTO customer_addresses (orgId, customerId)
        S->>DB: INSERT INTO customer_contacts (orgId, customerId)
        S->>DB: INSERT INTO customer_activities (CUSTOMER_CREATED)
        S->>DB: COMMIT
    end
    S-->>C: SafeCustomerResponse (omits taxId, createdBy, deletedAt)
```

## 5. Tenant-Isolation Design

- **Trusted Context Only**: `organizationId` and `userId` are derived exclusively from `req.organization` (`OrganizationContext`) via `requireOrganizationContext(req)` and `createTenantScope(ctx)`.
- **Strict Input Rejection**: Client-supplied `organizationId`, `createdBy`, `updatedBy`, `customerCode`, or `deletedAt` in request payloads or query parameters are rejected with `400 Bad Request` by `.strict()` Zod schemas.
- **Database-Level Isolation**: Composite unique keys `customers(id, organizationId)` and composite foreign keys on `customer_addresses`, `customer_contacts`, and `customer_activities` prevent cross-tenant child records at the PostgreSQL layer.
- **Uniform 404 Semantics**: Accessing a customer, address, contact, or activity belonging to another organization returns `404 Not Found` (`TenantResourceNotFoundError`), identical to a non-existent ID.

## 6. Transaction & Concurrency Strategy

- **Customer Code Allocation**: Uses `pg_advisory_xact_lock(hashtext('customer_code:' || organizationId))` inside `prisma.$transaction`, combined with a 5-attempt bounded retry on Prisma `P2002` unique violations.
- **Default Address & Primary Contact Switching**: `createCustomerAddress`, `updateCustomerAddress`, `createCustomerContact`, and `updateCustomerContact` acquire `pg_advisory_xact_lock` *before* reading the target record when `isDefault: true` or `isPrimary: true`, then atomically unset competing flags within the same transaction.
- **Atomic Activity Logging**: All mutations write their `CustomerActivity` record inside the same `$transaction`; any failure rolls back the entire business operation.
