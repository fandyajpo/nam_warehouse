import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import type { Database, DbExecutor } from "@/lib/db/client";
import { auditLogs, user } from "@/lib/db/schema";

export interface AuditInput {
  actorId: string;
  action: string;
  entityType: string;
  entityId: string;
  oldValue?: unknown;
  newValue?: unknown;
}

function serialize(value: unknown): string | null {
  if (value === undefined) return null;
  return JSON.stringify(value);
}

/**
 * Append-only audit trail. The application never updates or deletes rows in
 * audit_logs; only INSERT is used.
 */
export async function writeAuditLog(executor: DbExecutor, input: AuditInput): Promise<void> {
  await executor.insert(auditLogs).values({
    id: randomUUID(),
    actorId: input.actorId,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    oldValue: serialize(input.oldValue),
    newValue: serialize(input.newValue),
    createdAt: new Date(),
  });
}

export interface AuditLogEntry {
  id: string;
  actorId: string;
  actorName: string;
  action: string;
  entityType: string;
  entityId: string;
  oldValue: unknown;
  newValue: unknown;
  createdAt: string;
}

function parseJson(value: string | null): unknown {
  if (value === null) return null;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return value;
  }
}

export async function listAuditLogsForEntity(
  db: Database,
  entityType: string,
  entityId: string,
  limit = 100,
): Promise<AuditLogEntry[]> {
  const rows = await db
    .select({
      id: auditLogs.id,
      actorId: auditLogs.actorId,
      actorName: user.name,
      action: auditLogs.action,
      entityType: auditLogs.entityType,
      entityId: auditLogs.entityId,
      oldValue: auditLogs.oldValue,
      newValue: auditLogs.newValue,
      createdAt: auditLogs.createdAt,
    })
    .from(auditLogs)
    .innerJoin(user, eq(user.id, auditLogs.actorId))
    .where(and(eq(auditLogs.entityType, entityType), eq(auditLogs.entityId, entityId)))
    .orderBy(desc(auditLogs.createdAt))
    .limit(limit);

  return rows.map((row) => ({
    id: row.id,
    actorId: row.actorId,
    actorName: row.actorName,
    action: row.action,
    entityType: row.entityType,
    entityId: row.entityId,
    oldValue: parseJson(row.oldValue),
    newValue: parseJson(row.newValue),
    createdAt: row.createdAt.toISOString(),
  }));
}
