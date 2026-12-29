# Customer Data Model

## 1. Entity-Relationship Diagram

```mermaid
erDiagram
    Organization ||--o{ Customer : "owns (Restrict)"
    User ||--o{ Customer : "createdBy / updatedBy (SetNull)"
    Customer ||--o{ CustomerAddress : "has (Restrict, composite FK)"
    Customer ||--o{ CustomerContact : "has (Restrict, composite FK)"
    Customer ||--o{ CustomerActivity : "logs (Restrict, composite FK)"
    User ||--o{ CustomerActivity : "actorUser (SetNull)"

    Customer {
        uuid id PK
        string organizationId FK
        string customerCode
        enum customerType "INDIVIDUAL | BUSINESS"
        string firstName
        string lastName
        string businessName
        string email
        string phone
        string taxId
        enum status "ACTIVE | INACTIVE | ARCHIVED"
        text notes
        string createdBy FK
        string updatedBy FK
        datetime createdAt
        datetime updatedAt
        datetime deletedAt
    }

    CustomerAddress {
        uuid id PK
        uuid customerId FK
        string organizationId FK
        enum addressType "BILLING | BUSINESS | SHIPPING | OTHER"
        string addressLine1
        string addressLine2
        string city
        string state
        string postalCode
        string country
        boolean isDefault
    }

    CustomerContact {
        uuid id PK
        uuid customerId FK
        string organizationId FK
        string firstName
        string lastName
        string email
        string phone
        string designation
        boolean isPrimary
    }

    CustomerActivity {
        uuid id PK
        string organizationId FK
        uuid customerId FK
        string actorUserId FK
        enum activityType
        string description
        json metadata
        datetime createdAt
    }
```

## 2. Constraints & Indexes

- **`customers`**:
  - Primary Key: `id` (`UUID`)
  - Unique: `(id, organizationId)` (composite target for child FKs), `(organizationId, customerCode)`
  - Indexes: `(organizationId, status)`, `(organizationId, customerType)`, `(organizationId, deletedAt)`, `(organizationId, createdAt)`, `(organizationId, email)`, `(organizationId, businessName)`, `(organizationId, lastName, firstName)`
- **`customer_addresses`**:
  - Composite FK: `(customerId, organizationId)` -> `customers(id, organizationId)` (`ON DELETE RESTRICT`)
  - Indexes: `(organizationId, customerId)`, `(customerId, addressType, isDefault)`
- **`customer_contacts`**:
  - Composite FK: `(customerId, organizationId)` -> `customers(id, organizationId)` (`ON DELETE RESTRICT`)
  - Indexes: `(organizationId, customerId)`, `(customerId, isPrimary)`, `(organizationId, email)`
- **`customer_activities`**:
  - Composite FK: `(customerId, organizationId)` -> `customers(id, organizationId)` (`ON DELETE RESTRICT`)
  - Indexes: `(organizationId, customerId, createdAt)`, `(customerId, createdAt)`, `(actorUserId)`

## 3. Archival & Financial Preservation

- Customers are **never physically deleted** via the API. `DELETE /api/v1/customers/:customerId` sets `status = ARCHIVED` and `deletedAt = <timestamp>`.
- `ON DELETE RESTRICT` on `customer_addresses`, `customer_contacts`, and `customer_activities` prevents accidental hard deletion of customers with history.
- Future financial tables (`invoices`, `payments`, `commissions`, `payouts`) should reference `customers(id, organizationId)` with `ON DELETE RESTRICT` and check `isCustomerEligibleForNewFinancialRecords(status, deletedAt)` (`status === "ACTIVE" && deletedAt === null`) before creating new financial transactions.
