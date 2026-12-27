import { desc, eq, sql } from "drizzle-orm";
import type { Database, DbExecutor } from "@/lib/db/client";
import { auditLogs, user } from "@/lib/db/schema";
import { writeAuditLog } from "@/features/audit/server/audit-service";
import type { EmailDeliveryResult } from "@/lib/email";
import type { EmailDeliveryStatus } from "@/lib/email/status";

export const EMAIL_DELIVERY_ENTITY = "email_delivery";

export interface EmailDeliveryEntry {
  id: string;
  kind: string;
  recipient: string;
  status: EmailDeliveryStatus;
  errorCode: string | null;
  actorName: string;
  createdAt: string;
}

/** Record one email delivery attempt. Failures here never break the business action. */
export async function logEmailDelivery(
  executor: DbExecutor,
  input: {
    actorId: string;
    kind: string;
    recipient: string;
    subject?: string;
    result: EmailDeliveryResult;
  },
): Promise<void> {
  try {
    await writeAuditLog(executor, {
      actorId: input.actorId,
      action: `email.${input.result.status}`,
      entityType: EMAIL_DELIVERY_ENTITY,
      entityId: input.recipient,
      newValue: {
        kind: input.kind,
        recipient: input.recipient,
        status: input.result.status,
        subject: input.subject ?? null,
        errorCode: input.result.errorCode ?? null,
      },
    });
  } catch (error) {
    console.error("[email] could not record delivery attempt", { recipient: input.recipient, error });
  }
}

interface StoredDelivery {
  kind?: unknown;
  recipient?: unknown;
  status?: unknown;
  errorCode?: unknown;
}

function parseDelivery(value: string | null): StoredDelivery {
  if (!value) return {};
  try {
    const parsed = JSON.parse(value) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as StoredDelivery)
      : {};
  } catch {
    return {};
  }
}

function asStatus(value: unknown): EmailDeliveryStatus {
  return value === "sent" || value === "skipped" ? value : "failed";
}

/** Latest email delivery attempts, newest first. Super Admin settings only. */
export async function listEmailDeliveries(db: Database, limit = 10): Promise<EmailDeliveryEntry[]> {
  const rows = await db
    .select({
      id: auditLogs.id,
      actorName: user.name,
      newValue: auditLogs.newValue,
      createdAt: auditLogs.createdAt,
      entityId: auditLogs.entityId,
    })
    .from(auditLogs)
    .leftJoin(user, eq(user.id, auditLogs.actorId))
    .where(eq(auditLogs.entityType, EMAIL_DELIVERY_ENTITY))
    .orderBy(desc(auditLogs.createdAt), desc(sql`audit_logs.rowid`))
    .limit(limit);

  return rows.map((row) => {
    const stored = parseDelivery(row.newValue);
    return {
      id: row.id,
      kind: typeof stored.kind === "string" ? stored.kind : "email",
      recipient:
        typeof stored.recipient === "string" ? stored.recipient : row.entityId,
      status: asStatus(stored.status),
      errorCode: typeof stored.errorCode === "string" ? stored.errorCode : null,
      actorName: row.actorName ?? "System",
      createdAt: row.createdAt.toISOString(),
    };
  });
}
