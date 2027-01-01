# User Database Design (Phase 12.2)

The User database foundation is **already implemented and migrated** in `apps/api/prisma/schema.prisma` (Prisma 7.10.1, `prisma-client` generator outputting to `../src/generated/prisma`, PostgreSQL adapter `@prisma/adapter-pg`).

## Implemented `User` Model (`users`)

- **Primary Key**: `id String @id @default(cuid())`
- **Identity**: `firstName`, `lastName`, `email` (`@unique @db.VarChar(320)`)
- **Auth**: `passwordHash` (Argon2id via `password.service.ts`), `emailVerifiedAt DateTime?`
- **Lifecycle**: `status UserStatus @default(ACTIVE)` (`ACTIVE`, `INACTIVE`, `SUSPENDED`, `PENDING_VERIFICATION`), `@@index([status])`
- **Audit Timestamps**: `createdAt`, `updatedAt`
- **Preservation**: Soft lifecycle via `status`; financial/audit relations use `onDelete: SetNull` / `Restrict` so historical records are never lost.
