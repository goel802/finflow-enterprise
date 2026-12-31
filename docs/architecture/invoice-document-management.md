# Invoice Document Management Architecture

## Overview

Phase 9.7 introduces `InvoiceDocument` (`invoice_documents`) to track generated invoice PDFs without storing binary PDFs in PostgreSQL.

## Storage Abstraction

[document-storage.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/infrastructure/storage/document-storage.ts) defines `DocumentStorageAdapter` (`save`, `get`, `exists`, `delete`, `getMetadata`) and `LocalDocumentStorageAdapter` for development/testing:
- Files are stored outside any static/public directory (`DOCUMENT_STORAGE_ROOT` or `storage/documents`).
- Keys follow `org-{organizationId}/invoices/{invoiceId}/{type}-v{version}-{rand}.pdf`.
- Production deployments should implement an S3/GCS `ObjectStorageAdapter` conforming to `DocumentStorageAdapter`.

## Failure & Compensation Strategy

Because PostgreSQL transactions cannot roll back filesystem writes:
1. If `storage.save()` fails, a `FAILED` `InvoiceDocument` record is persisted with `failureReason`.
2. If `prisma.$transaction` fails after `storage.save()`, a compensating `storage.delete()` removes the orphan file.
