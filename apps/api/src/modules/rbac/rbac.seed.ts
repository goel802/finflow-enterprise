import type { PrismaClient } from "../../generated/prisma/client.js";
import { prisma } from "../../infrastructure/database/prisma.js";
import {
  DEFAULT_ROLE_DEFINITIONS,
  PERMISSION_CATALOG,
} from "./permissions.catalog.js";

export type PrismaClientLike = Pick<
  PrismaClient,
  "$transaction" | "permission" | "role" | "rolePermission"
>;

/**
 * Idempotently syncs the global Permission catalog into PostgreSQL.
 */
export async function syncPermissionCatalog(
  db: PrismaClientLike = prisma,
): Promise<Map<string, string>> {
  const keyToId = new Map<string, string>();

  for (const entry of PERMISSION_CATALOG) {
    const record = await db.permission.upsert({
      where: { key: entry.key },
      update: {
        name: entry.name,
        description: entry.description,
        module: entry.module,
      },
      create: {
        key: entry.key,
        name: entry.name,
        description: entry.description,
        module: entry.module,
      },
      select: { id: true, key: true },
    });
    keyToId.set(record.key, record.id);
  }

  return keyToId;
}

/**
 * Idempotently provisions the 6 default system-managed roles and their
 * RolePermission mappings for a specific organization.
 * Does NOT create Organization records.
 */
export async function provisionDefaultRolesForOrganization(
  organizationId: string,
  db: PrismaClient = prisma,
): Promise<{ rolesProvisioned: number; permissionsSynced: number }> {
  const permissionMap = await syncPermissionCatalog(db);

  let rolesProvisioned = 0;

  await db.$transaction(async (tx) => {
    for (const def of DEFAULT_ROLE_DEFINITIONS) {
      const role = await tx.role.upsert({
        where: {
          organizationId_name: {
            organizationId,
            name: def.name,
          },
        },
        update: {
          description: def.description,
          isSystemManaged: true,
        },
        create: {
          organizationId,
          name: def.name,
          description: def.description,
          isSystemManaged: true,
        },
        select: { id: true },
      });

      const mappings = def.permissions
        .map((key) => permissionMap.get(key))
        .filter((pid): pid is string => Boolean(pid))
        .map((permissionId) => ({
          roleId: role.id,
          permissionId,
        }));

      if (mappings.length > 0) {
        await tx.rolePermission.createMany({
          data: mappings,
          skipDuplicates: true,
        });
      }

      rolesProvisioned += 1;
    }
  });

  return {
    rolesProvisioned,
    permissionsSynced: permissionMap.size,
  };
}
