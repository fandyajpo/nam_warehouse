import { and, count, eq, inArray, ne } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/lib/db/client";
import { auditLogs, receivingRecords, user } from "@/lib/db/schema";
import { AppError, forbidden } from "@/lib/errors";
import { canAccessSettings } from "@/lib/permissions";
import { createQcService } from "@/features/qc/server/qc-service";
import { createUserService } from "@/features/users/server/user-service";
import type { Actor } from "@/types/domain";

export interface DemoCleanupUser {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
  hasAuditHistory: boolean;
}

export interface DemoCleanupRecord {
  id: string;
  receivingNumber: string;
  supplier: string;
  product: string;
}

export interface DemoCleanupSkippedRecord extends DemoCleanupRecord {
  reason: string;
}

export interface DemoCleanupPreview {
  users: DemoCleanupUser[];
  records: DemoCleanupRecord[];
  skippedRecords: DemoCleanupSkippedRecord[];
}

export interface DemoCleanupResult {
  deletedRecords: number;
  deletedUsers: number;
  skippedUsers: number;
  skippedRecords: number;
  skipped: Array<{ email: string; reason: string }>;
  skippedRecordDetails: Array<{ receivingNumber: string; reason: string }>;
}

const confirmCleanupSchema = z.object({
  confirm: z.literal(true, { error: "Confirm that you want to delete the demo data." }),
});

const DEMO_DOMAINS = ["example.com", "example.org", "example.net"];

/** Test addresses used for demos: example.com/org/net and any .test domain. */
export function isDemoEmail(email: string): boolean {
  const domain = email.trim().toLowerCase().split("@")[1] ?? "";
  return DEMO_DOMAINS.includes(domain) || domain.endsWith(".test");
}

function isProtectedEmail(email: string): boolean {
  const configured = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  if (!configured) return false;
  return configured === email.trim().toLowerCase();
}

export function createDemoCleanupService({ db }: { db: Database }) {
  async function previewDemoData(actor: Actor): Promise<DemoCleanupPreview> {
    if (!actor.isActive) throw forbidden("Your account is inactive.");
    if (!canAccessSettings(actor.role)) {
      throw forbidden("Only a Super Admin can clean up demo data.");
    }

    const candidates = await db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        isActive: user.isActive,
        role: user.role,
      })
      .from(user);
    const demoUsers = candidates.filter(
      (row) =>
        isDemoEmail(row.email) &&
        row.id !== actor.id &&
        row.role !== "SUPER_ADMIN" &&
        !isProtectedEmail(row.email),
    );

    if (demoUsers.length === 0) return { users: [], records: [], skippedRecords: [] };

    const ids = demoUsers.map((row) => row.id);
    const demoIdSet = new Set(ids);
    const auditRows = await db
      .select({ actorId: auditLogs.actorId, value: count() })
      .from(auditLogs)
      .where(inArray(auditLogs.actorId, ids))
      .groupBy(auditLogs.actorId);
    const hasAudit = new Set(
      auditRows.filter((row) => (row.value ?? 0) > 0).map((row) => row.actorId),
    );

    // Only records created by a demo user are candidates. Records assigned to a
    // demo user but created by a real user are never touched.
    const recordRows = await db
      .select({
        id: receivingRecords.id,
        receivingNumber: receivingRecords.receivingNumber,
        supplier: receivingRecords.supplier,
        product: receivingRecords.product,
        qcBy: receivingRecords.qcBy,
      })
      .from(receivingRecords)
      .where(inArray(receivingRecords.createdBy, ids))
      .limit(500);

    // Every record has a qc.created entry. Any other audit entry means someone
    // changed, submitted, reopened, or rolled back the record, so keep it.
    const changedRecordIds = new Set<string>();
    if (recordRows.length > 0) {
      const changedRows = await db
        .selectDistinct({ entityId: auditLogs.entityId })
        .from(auditLogs)
        .where(
          and(
            eq(auditLogs.entityType, "qc_record"),
            inArray(auditLogs.entityId, recordRows.map((row) => row.id)),
            ne(auditLogs.action, "qc.created"),
          ),
        );
      for (const row of changedRows) changedRecordIds.add(row.entityId);
    }

    const records: DemoCleanupRecord[] = [];
    const skippedRecords: DemoCleanupSkippedRecord[] = [];
    for (const row of recordRows) {
      const base: DemoCleanupRecord = {
        id: row.id,
        receivingNumber: row.receivingNumber,
        supplier: row.supplier,
        product: row.product,
      };
      if (changedRecordIds.has(row.id)) {
        skippedRecords.push({
          ...base,
          reason: "Kept: this record has audit history.",
        });
        continue;
      }
      if (row.qcBy && !demoIdSet.has(row.qcBy)) {
        skippedRecords.push({
          ...base,
          reason: "Kept: QC is assigned to a person outside the demo data.",
        });
        continue;
      }
      records.push(base);
    }

    return {
      users: demoUsers.map((row) => ({
        id: row.id,
        name: row.name,
        email: row.email,
        isActive: row.isActive,
        hasAuditHistory: hasAudit.has(row.id),
      })),
      records,
      skippedRecords,
    };
  }

  /**
   * Delete demo users and only the safe demo records (created by a demo user,
   * no audit history, no QC person outside the demo data). Risky records are
   * skipped and reported. Safe to run again: a second run finds nothing and
   * reports zero deletes.
   */
  async function cleanupDemoData(
    actor: Actor,
    rawInput: Record<string, unknown>,
  ): Promise<DemoCleanupResult> {
    confirmCleanupSchema.parse(rawInput);
    const preview = await previewDemoData(actor);
    if (preview.users.length === 0) {
      return {
        deletedRecords: 0,
        deletedUsers: 0,
        skippedUsers: 0,
        skippedRecords: 0,
        skipped: [],
        skippedRecordDetails: [],
      };
    }

    const qcService = createQcService({ db });
    const userService = createUserService({ db });

    let deletedRecords = 0;
    const recordIds = preview.records.map((row) => row.id);
    for (let index = 0; index < recordIds.length; index += 200) {
      const chunk = recordIds.slice(index, index + 200);
      const result = await qcService.deleteRecords(actor, { ids: chunk });
      deletedRecords += result.deleted;
    }

    let deletedUsers = 0;
    const skipped: Array<{ email: string; reason: string }> = [];
    for (const demoUser of preview.users) {
      if (demoUser.hasAuditHistory) {
        skipped.push({
          email: demoUser.email,
          reason: "This user has audit history and is kept for the audit trail. Deactivate it instead.",
        });
        continue;
      }
      try {
        await userService.deleteUser(actor, demoUser.id);
        deletedUsers += 1;
      } catch (error) {
        skipped.push({
          email: demoUser.email,
          reason: error instanceof AppError ? error.message : "Could not delete this user.",
        });
      }
    }

    return {
      deletedRecords,
      deletedUsers,
      skippedUsers: skipped.length,
      skippedRecords: preview.skippedRecords.length,
      skipped,
      skippedRecordDetails: preview.skippedRecords.map((row) => ({
        receivingNumber: row.receivingNumber,
        reason: row.reason,
      })),
    };
  }

  return { previewDemoData, cleanupDemoData };
}

export type DemoCleanupService = ReturnType<typeof createDemoCleanupService>;
