# Payment Recording Rules

- All payments recorded via `POST /api/v1/payments` start in `PENDING` status and receive a concurrency-safe internal `paymentReference` (`PAY-REF-000001`, etc.) via `PaymentNumberSequence` (`SELECT ... FOR UPDATE`).
- `paymentNumber` and `receivedAt` remain `null` until settlement/confirmation.
- Unallocated payments (no `allocations` or `SUM(allocations) < amount`) are supported; remaining funds are tracked on `Payment.unallocatedAmount`.
- `PaymentIdempotencyKey` + `pg_advisory_xact_lock` protects against duplicate submissions (replays return `200`, conflicting payloads return `409`).
- All arithmetic uses `Prisma.Decimal` at scale 4 (`ROUND_HALF_UP`).
