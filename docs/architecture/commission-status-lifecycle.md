# Commission Status Lifecycle (Implemented — Phase 7.4)

```
DRAFT
  │
  ▼
PENDING_REVIEW ──┬──▶ APPROVED ──▶ PARTIALLY_PAID ──▶ PAID  (Phase 8 Payouts)
                 ├──▶ REJECTED
                 └──▶ ON_HOLD ──▶ PENDING_REVIEW
```

- Every transition in `commission-workflow.service.ts` validates the source status and uses conditional `updateMany` (`where: { id, organizationId, status: expectedStatus }`) inside `prisma.$transaction`.
- Every transition appends an immutable row to `commission_status_history` and `commission_activities`.
