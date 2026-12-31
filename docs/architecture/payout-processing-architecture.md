# Payout Processing Architecture

- **Provider Adapter Interface (`payout-provider.adapter.ts`):** Decouples payout execution from payment gateways. `SandboxPayoutProviderAdapter` returns deterministic simulated results (`isSimulated: true`).
- **3-Phase Execution Pattern (`payout-processing.service.ts`):**
  1. `claimPayoutAttempt`: Transactional `pg_advisory_xact_lock`, idempotency check, integrity validation, `Payout.status = "PROCESSING"`, `PayoutProcessingAttempt` (`INITIATED`).
  2. `provider.executePayout`: Runs outside the database transaction so DB locks are never held across external I/O.
  3. `finalizePayoutAttempt`: Transactional update of attempt (`SUCCEEDED`/`FAILED`), `Payout` (`COMPLETED`/`FAILED`), `PayoutFailure`, `PayoutStatusHistory`, `PayoutActivity`, and `syncBatchStatusFromChildPayouts`.
