# Invoice Document Security

- **Authentication & RBAC**: `POST .../documents/pdf` requires `invoices.update`; `GET .../documents`, `GET .../documents/:documentId`, and `GET .../documents/:documentId/download` require `invoices.read`.
- **Tenant Isolation**: All lookups verify `(documentId, invoiceId, organizationId)` and `invoice.deletedAt === null`.
- **Path Traversal Prevention**: `LocalDocumentStorageAdapter` validates keys, rejects `..` / null bytes / absolute paths, and verifies resolved paths remain inside `rootDir`.
- **Integrity**: SHA-256 checksum and byte length are verified on every download before streaming with `Content-Type: application/pdf`, `Cache-Control: private, no-store, max-age=0`, and `X-Content-Type-Options: nosniff`.
- **No Path Leakage**: `storageKey` and physical paths are never returned in API responses.
