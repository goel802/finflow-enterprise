# Invoice Tax Rules

## Current Tax Model

- No shared `TaxConfiguration` master table exists in the current schema; tax components are passed explicitly per item and stored as immutable historical snapshots in `InvoiceTax`.
- **Exclusive Tax**: All taxes are calculated on post-discount `taxableAmount` (`taxAmount = taxableAmount * taxRate / 100`).
- **Tax-Exempt Items**: Supported via an empty `taxes: []` array.
- **Multiple Tax Components**: Supported per item (e.g., `CGST` + `SGST`), with duplicate non-`OTHER` `taxType` values on the same item rejected (`DUPLICATE_TAX_TYPE`).
- **Rate Boundaries**: `0 <= taxRate <= 100`.

## Out-of-Scope / Unresolved Policy Decisions

- **Tax-inclusive pricing**: Not supported in Phase 9.5; requires explicit business policy.
- **Compound taxes** (e.g., `CESS` calculated on `taxAmount` rather than `taxableAmount`): Not supported; requires explicit business policy.
- **Shared Tax Master (`TaxConfiguration`)**: Deferred until tax-master requirements are finalized.
