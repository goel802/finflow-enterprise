# Audit Log APIs (Phase 12.11)

| Endpoint | Permission | Behavior |
| --- | --- | --- |
| `GET /api/v1/audit-logs` | `audit_logs.read` | Paginated (`limit <= 100`), org-scoped list supporting `startDate`, `endDate`, `actorUserId`, `eventType`, `action`, `resourceType`, `resourceId`, `sortOrder` |
| `GET /api/v1/audit-logs/:auditLogId` | `audit_logs.read` | Single audit record (`404` on cross-tenant/missing) |

Strictly **append-only**: `PATCH`, `PUT`, and `DELETE` endpoints are intentionally not exposed.
