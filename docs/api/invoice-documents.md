# Invoice Documents APIs

1. `POST /api/v1/invoices/:invoiceId/documents/pdf` (`invoices.update`)
   - Body: `{ "mode"?: "PREVIEW" | "OFFICIAL" }`
   - Returns `201 Created` (or `200 OK` with `reused: true` for existing `OFFICIAL` PDF on same `invoiceVersion`).
2. `GET /api/v1/invoices/:invoiceId/documents` (`invoices.read`)
   - Query: `page`, `limit`
   - Returns paginated document metadata without `storageKey`.
3. `GET /api/v1/invoices/:invoiceId/documents/:documentId` (`invoices.read`)
   - Returns document metadata.
4. `GET /api/v1/invoices/:invoiceId/documents/:documentId/download` (`invoices.read`)
   - Streams verified PDF bytes with `Content-Type: application/pdf` and `Content-Disposition: attachment`.
