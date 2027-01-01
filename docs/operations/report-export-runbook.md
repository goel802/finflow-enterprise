# Report Export Runbook (Phase 11.7)

- **Format support**: `CSV` and `PDF` only. `XLSX` returns `400` until `exceljs` is installed.
- **Row cap**: `100` rows per synchronous export.
- **Checksums**: Every response includes `X-Report-Checksum` (SHA-256 hex digest).
- **Email delivery**: Not implemented (no email provider configured).
