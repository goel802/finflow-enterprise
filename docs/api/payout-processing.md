# Payout Processing & Failure Handling API Specification

> **IMPORTANT:** All processing in Phase 8.6 uses `SandboxPayoutProviderAdapter` (`SANDBOX_MOCK_PROVIDER`, `isSimulated: true`). No real bank transfers or live payment gateways are invoked.

| Method | Route | Permission | Purpose |
|---|---|---|---|
| `POST` | `/api/v1/payouts/:payoutId/process` | `payouts.process` | Execute single `APPROVED` payout in sandbox mode (`Idempotency-Key` supported) |
| `POST` | `/api/v1/payouts/batches/:batchId/process` | `payouts.process` | Process eligible `APPROVED` child payouts in a batch (bounded concurrency `3`) |
| `GET` | `/api/v1/payouts/:payoutId/processing-attempts` | `payouts.read` | Paginated processing attempt history |
| `GET` | `/api/v1/payouts/failed` | `payouts.read` | Paginated failed payouts with category & retryable filters |
| `POST` | `/api/v1/payouts/:payoutId/retry` | `payouts.process` | Retry a `FAILED` retryable payout (up to `MAX_PAYOUT_RETRIES = 3`) |
