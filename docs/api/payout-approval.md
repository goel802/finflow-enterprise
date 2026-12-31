# Payout Approval & Review API Specification

> **Implementation Status:** Implemented in Phase 8.5 (`POST /batches/:batchId/submit`, `GET /review`, `POST /batches/:batchId/approve`, `POST /batches/:batchId/reject`).

## 1. Endpoints

| Method | Route | Permission | Purpose |
|---|---|---|---|
| `POST` | `/api/v1/payouts/batches/:batchId/submit` | `payouts.create` | Validate integrity & transition `DRAFT → PENDING_REVIEW` |
| `GET` | `/api/v1/payouts/review` | `payouts.read` | Paginated review queue (default `status=PENDING_REVIEW`) with search & filters |
| `POST` | `/api/v1/payouts/batches/:batchId/approve` | `payouts.approve` | Revalidate integrity & transition `PENDING_REVIEW → APPROVED` |
| `POST` | `/api/v1/payouts/batches/:batchId/reject` | `payouts.approve` | Transition `PENDING_REVIEW → REJECTED` with mandatory `reason` |
