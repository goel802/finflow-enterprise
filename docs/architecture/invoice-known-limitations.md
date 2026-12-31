# Invoice Management Known Limitations

1. **Local Document Storage Only (P2)**: `LocalDocumentStorageAdapter` stores PDFs on local disk. Multi-instance production deployments require an S3/GCS `DocumentStorageAdapter`.
2. **No Shared Tax Master Table (P2)**: No `TaxConfiguration` master table exists; tax components are supplied per item and stored as historical `InvoiceTax` snapshots. Tax-inclusive pricing and compound taxes are out of scope.
3. **Maker-Checker Self-Approval Toggle (P2)**: Role separation exists (`FINANCE_EXECUTIVE` vs `FINANCE_MANAGER`), but strict same-user self-approval blocking is not hardcoded without an organization-level policy setting.
4. **Cancellation / Voiding Endpoints (P2)**: `CANCELLED` and `VOID` statuses exist in `InvoiceStatus`, but dedicated cancellation/voiding endpoints are deferred to a subsequent workflow/payment phase.
5. **Payment Integration (Out of Scope)**: `amountPaid` and `balanceDue` are tracked on `Invoice`; `Payment` and `InvoicePaymentAllocation` belong to the upcoming Payment Management module.
6. **OpenAPI / Swagger & ESLint (P3)**: No OpenAPI spec or installed `eslint` binary exists in `apps/api`.
