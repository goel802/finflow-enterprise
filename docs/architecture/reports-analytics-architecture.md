# Reports & Analytics Architecture (Phase 11.1)

## Overview

The Reports & Analytics module provides read-only financial and operational insights across Partner, Commission, Payout, Invoice, and Payment domains inside the existing FinFlow Enterprise modular monolith.

**Phase 11.1 scope**: Architecture, domain modeling, metric definitions, data-source mapping, security design, and documentation only. No APIs or migrations are implemented in this phase.

## Architecture Diagram

```mermaid
flowchart TD
    Client["Frontend / API Consumer"] --> Routes["src/modules/reports/reports.routes.ts"]
    Routes --> Auth["authenticate + resolveOrganizationContext + requirePermission"]
    Auth --> Controller["reports.controller.ts"]
    Controller --> Service["reports.service.ts (and domain report services)"]
    Service --> Repo["reports.repository.ts (Read-only tenant-scoped Prisma aggregations)"]
    Repo --> DB[("PostgreSQL 17 (Prisma ORM 7)")]
    Service -.-> Shared["Existing authoritative financial definitions (no mutation / no duplicate math)"]
```

## Proposed Module Structure

Adapting to the existing flat modular convention used by `invoices/` and `payments/`:

```text
apps/api/src/modules/reports/
  reports.routes.ts
  reports.controller.ts
  reports.schemas.ts
  reports.service.ts
  reports.repository.ts
  reports.types.ts
  reports.constants.ts
  reports-export.service.ts   # Reserved for Phase 11.7
```

## Layer Responsibilities

- **Controller**: Parses query parameters with Zod `.strict()` schemas, enforces authenticated organization context, invokes service orchestration, formats standardized responses.
- **Service**: Coordinates metric definitions, date-range boundaries (UTC normalized), currency grouping, empty-data normalization, and business reporting rules.
- **Repository**: Strictly read-only, tenant-scoped (`organizationId`) Prisma aggregations (`groupBy`, `aggregate`, `count`, parameterized `$queryRaw` where needed for date bucketing). Never mutates financial records.

## Core Design Principles

1. **Zero duplicated financial records**: Reports read directly from authoritative domain tables (`invoices`, `payments`, `payment_allocations`, `payment_refunds`, `partner_commissions`, `payouts`, `partners`).
2. **Zero mutation**: Every reporting endpoint is strictly read-only.
3. **Currency isolation**: Monetary metrics are always grouped by `currency` (`INR`, `USD`, etc.). Never sum across currencies.
4. **Decimal-safe arithmetic**: All monetary aggregations use PostgreSQL `DECIMAL(18,4)` / `Prisma.Decimal` serialized as fixed-scale strings (`"0.0000"`).
