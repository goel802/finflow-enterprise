# Invoice Integration Review

## Architecture Summary

- **Routes**: [invoices.routes.ts](file:///d:/Projects/finflow-enterprise/apps/api/src/modules/invoices/invoices.routes.ts) — 17 endpoints cleanly ordered without route conflicts.
- **Services**: Separated into creation/updates (`invoices.service.ts`), read/summary/queue (`invoices-read.service.ts`), calculation (`invoice-calculation.service.ts`), lifecycle (`invoice-lifecycle.service.ts`), PDF template (`invoice-pdf-template.service.ts`), and documents (`invoice-document.service.ts`).
- **Storage**: `LocalDocumentStorageAdapter` in `document-storage.ts` (development/testing); cloud object storage deferred.

## Defects Discovered & Fixed During Phases 9.1–9.8

1. **Migration BOM (P2, Fixed)**: PowerShell UTF-8 BOM in initial migration SQL fixed by writing UTF-8 without BOM.
2. **TS2742 Inferred Return Type (P2, Fixed)**: Added explicit `: RequestHandler` annotations in `invoices.controller.ts`.
3. **Duplicate Controller Declarations (P1, Fixed)**: Removed duplicate controller block introduced during Phase 9.7 edit.
4. **Dynamic `DOCUMENT_STORAGE_ROOT` (P2, Fixed)**: Updated `LocalDocumentStorageAdapter` to resolve `process.env.DOCUMENT_STORAGE_ROOT` dynamically for ESM test isolation.
