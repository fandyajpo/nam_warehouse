import { randomUUID } from "node:crypto";
import { and, asc, count, desc, eq, inArray, like, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import type { Database, DbExecutor } from "@/lib/db/client";
import {
  qcChecks,
  qcQuantitySummary,
  receivingRecords,
  receivingSequences,
  user,
} from "@/lib/db/schema";
import { AppError, badRequest, conflict, forbidden, notFound } from "@/lib/errors";
import {
  canAssignQc,
  canEditRecord,
  canReopenRecord,
  canSubmitRecord,
  canViewRecord,
  isAdminRole,
} from "@/lib/permissions";
import { sendQcReopenedNotifications, sendQcSubmittedNotifications } from "@/lib/email";
import {
  receivingRecordInputSchema,
  reopenRecordSchema,
  recordListQuerySchema,
} from "@/schemas/qc";
import type { AnalyticsFilter, RecordListQuery } from "@/schemas/qc";
import { PARAMETER_KEYS } from "@/types/domain";
import type {
  Actor,
  CheckResult,
  FinalDecision,
  ParameterKey,
  RecordStatus,
} from "@/types/domain";
import { listAuditLogsForEntity, writeAuditLog } from "@/features/audit/server/audit-service";
import type { AuditLogEntry } from "@/features/audit/server/audit-service";
import { validateForSubmit } from "@/features/qc/rules";
import { recordFilterConditions, scopeConditions } from "./filters";

export interface QcCheckDto {
  parameterKey: ParameterKey;
  result: CheckResult;
  notes: string | null;
}

export interface QuantitySummaryDto {
  passQuantity: number;
  reworkQuantity: number;
  rejectQuantity: number;
}

export interface ReceivingRecordListItem {
  id: string;
  receivingNumber: string;
  receivingDate: string;
  supplier: string;
  product: string;
  collection: string | null;
  totalReceived: number;
  passQuantity: number;
  reworkQuantity: number;
  rejectQuantity: number;
  status: RecordStatus;
  finalDecision: FinalDecision | null;
  qcBy: { id: string; name: string };
  createdBy: { id: string; name: string };
  createdAt: string;
  updatedAt: string;
  submittedAt: string | null;
}

export interface ReceivingRecordDetail extends ReceivingRecordListItem {
  receivedBy: string;
  notes: string | null;
  summary: QuantitySummaryDto;
  checks: QcCheckDto[];
  permissions: {
    canEdit: boolean;
    canSubmit: boolean;
    canReopen: boolean;
  };
}

export interface PagedRecords {
  items: ReceivingRecordListItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface FilterOptions {
  suppliers: string[];
  products: string[];
  collections: string[];
  employees: Array<{ id: string; name: string }>;
}

const qcUser = alias(user, "qc_user");
const creatorUser = alias(user, "creator_user");

interface RawRecordRow {
  id: string;
  receivingNumber: string;
  receivingDate: string;
  supplier: string;
  product: string;
  collection: string | null;
  totalReceived: number;
  receivedBy: string;
  status: RecordStatus;
  finalDecision: FinalDecision | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
  submittedAt: Date | null;
  createdById: string;
  createdByName: string;
  qcById: string;
  qcByName: string;
  passQuantity: number;
  reworkQuantity: number;
  rejectQuantity: number;
}

const recordSelection = {
  id: receivingRecords.id,
  receivingNumber: receivingRecords.receivingNumber,
  receivingDate: receivingRecords.receivingDate,
  supplier: receivingRecords.supplier,
  product: receivingRecords.product,
  collection: receivingRecords.collection,
  totalReceived: receivingRecords.totalReceived,
  receivedBy: receivingRecords.receivedBy,
  status: receivingRecords.status,
  finalDecision: receivingRecords.finalDecision,
  notes: receivingRecords.notes,
  createdAt: receivingRecords.createdAt,
  updatedAt: receivingRecords.updatedAt,
  submittedAt: receivingRecords.submittedAt,
  createdById: creatorUser.id,
  createdByName: creatorUser.name,
  qcById: qcUser.id,
  qcByName: qcUser.name,
  passQuantity: qcQuantitySummary.passQuantity,
  reworkQuantity: qcQuantitySummary.reworkQuantity,
  rejectQuantity: qcQuantitySummary.rejectQuantity,
};

function toListItem(row: RawRecordRow): ReceivingRecordListItem {
  return {
    id: row.id,
    receivingNumber: row.receivingNumber,
    receivingDate: row.receivingDate,
    supplier: row.supplier,
    product: row.product,
    collection: row.collection,
    totalReceived: row.totalReceived,
    passQuantity: row.passQuantity,
    reworkQuantity: row.reworkQuantity,
    rejectQuantity: row.rejectQuantity,
    status: row.status,
    finalDecision: row.finalDecision,
    qcBy: { id: row.qcById, name: row.qcByName },
    createdBy: { id: row.createdById, name: row.createdByName },
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    submittedAt: row.submittedAt ? row.submittedAt.toISOString() : null,
  };
}

function orderChecks(checks: QcCheckDto[]): QcCheckDto[] {
  return [...checks].sort(
    (a, b) => PARAMETER_KEYS.indexOf(a.parameterKey) - PARAMETER_KEYS.indexOf(b.parameterKey),
  );
}

function assertActiveActor(actor: Actor): void {
  if (!actor.isActive) throw forbidden("Your account is inactive.");
}

interface RecordSnapshot {
  receivingDate: string;
  supplier: string;
  product: string;
  collection: string | null;
  totalReceived: number;
  receivedBy: string;
  qcBy: string;
  finalDecision: FinalDecision | null;
  notes: string | null;
  summary: QuantitySummaryDto;
  checks: Array<{ parameterKey: ParameterKey; result: CheckResult; notes: string | null }>;
}

function snapshotsEqual(a: RecordSnapshot, b: RecordSnapshot): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function createQcService({ db }: { db: Database }) {
  async function loadRow(executor: DbExecutor, id: string): Promise<RawRecordRow | undefined> {
    const [row] = await executor
      .select(recordSelection)
      .from(receivingRecords)
      .innerJoin(qcQuantitySummary, eq(qcQuantitySummary.receivingId, receivingRecords.id))
      .innerJoin(qcUser, eq(qcUser.id, receivingRecords.qcBy))
      .innerJoin(creatorUser, eq(creatorUser.id, receivingRecords.createdBy))
      .where(eq(receivingRecords.id, id))
      .limit(1);
    return row;
  }

  async function loadChecks(executor: DbExecutor, id: string): Promise<QcCheckDto[]> {
    const rows = await executor
      .select({
        parameterKey: qcChecks.parameterKey,
        result: qcChecks.result,
        notes: qcChecks.notes,
      })
      .from(qcChecks)
      .where(eq(qcChecks.receivingId, id));
    return orderChecks(rows.map((row) => ({ ...row })));
  }

  async function detailFromRow(
    executor: DbExecutor,
    row: RawRecordRow,
    actor: Actor,
  ): Promise<ReceivingRecordDetail> {
    const checks = await loadChecks(executor, row.id);
    const base = toListItem(row);
    const access = { createdBy: row.createdById, qcBy: row.qcById, status: row.status };
    return {
      ...base,
      receivedBy: row.receivedBy,
      notes: row.notes,
      summary: {
        passQuantity: row.passQuantity,
        reworkQuantity: row.reworkQuantity,
        rejectQuantity: row.rejectQuantity,
      },
      checks,
      permissions: {
        canEdit: canEditRecord(actor, access),
        canSubmit: canSubmitRecord(actor, access),
        canReopen: canReopenRecord(actor, access),
      },
    };
  }

  async function resolveQcAssignee(
    actor: Actor,
    requestedQcBy: string | undefined,
    currentQcBy?: string,
  ): Promise<string> {
    if (!canAssignQc(actor.role)) {
      if (requestedQcBy && requestedQcBy !== actor.id) {
        throw forbidden("Employees cannot assign another employee as QC.");
      }
      return currentQcBy ?? actor.id;
    }

    const candidate = requestedQcBy ?? currentQcBy;
    if (!candidate) {
      throw badRequest("Select an active employee as QC.", "QC_ASSIGNEE_REQUIRED", {
        field: "qcBy",
      });
    }
    if (currentQcBy !== undefined && candidate === currentQcBy) {
      return candidate;
    }
    const [assignee] = await db
      .select({ id: user.id, role: user.role, isActive: user.isActive })
      .from(user)
      .where(eq(user.id, candidate))
      .limit(1);
    if (!assignee || !assignee.isActive || assignee.role !== "EMPLOYEE") {
      throw badRequest("QC By must be an active employee.", "INVALID_QC_ASSIGNEE", {
        field: "qcBy",
      });
    }
    return assignee.id;
  }

  async function nextReceivingNumber(executor: DbExecutor, receivingDate: string): Promise<string> {
    const prefix = `RCV-${receivingDate.replaceAll("-", "")}`;
    const [row] = await executor
      .insert(receivingSequences)
      .values({ prefix, lastValue: 1 })
      .onConflictDoUpdate({
        target: receivingSequences.prefix,
        set: { lastValue: sql`${receivingSequences.lastValue} + 1` },
      })
      .returning({ lastValue: receivingSequences.lastValue });
    if (!row) throw new AppError(500, "RECEIVING_NUMBER_FAILED", "Could not generate a receiving number.");
    return `${prefix}-${String(row.lastValue).padStart(4, "0")}`;
  }

  async function createRecord(actor: Actor, rawInput: unknown): Promise<ReceivingRecordDetail> {
    assertActiveActor(actor);
    const input = receivingRecordInputSchema.parse(rawInput);
    const qcById = await resolveQcAssignee(actor, input.qcBy);

    const now = new Date();
    const recordId = randomUUID();

    await db.transaction(async (tx) => {
      const receivingNumber = await nextReceivingNumber(tx, input.receivingDate);
      await tx.insert(receivingRecords).values({
        id: recordId,
        receivingNumber,
        receivingDate: input.receivingDate,
        supplier: input.supplier,
        product: input.product,
        collection: input.collection ?? null,
        totalReceived: input.totalReceived,
        receivedBy: input.receivedBy,
        createdBy: actor.id,
        qcBy: qcById,
        finalDecision: input.finalDecision ?? null,
        status: "DRAFT",
        notes: input.notes ?? null,
        createdAt: now,
        updatedAt: now,
        submittedAt: null,
      });
      await tx.insert(qcQuantitySummary).values({
        id: randomUUID(),
        receivingId: recordId,
        passQuantity: input.summary.passQuantity,
        reworkQuantity: input.summary.reworkQuantity,
        rejectQuantity: input.summary.rejectQuantity,
        createdAt: now,
        updatedAt: now,
      });
      if (input.checks.length > 0) {
        await tx.insert(qcChecks).values(
          input.checks.map((check) => ({
            id: randomUUID(),
            receivingId: recordId,
            parameterKey: check.parameterKey,
            result: check.result,
            notes: check.notes ?? null,
            createdAt: now,
            updatedAt: now,
          })),
        );
      }
      await writeAuditLog(tx, {
        actorId: actor.id,
        action: "qc.created",
        entityType: "qc_record",
        entityId: recordId,
        newValue: {
          receivingNumber,
          status: "DRAFT",
          receivingDate: input.receivingDate,
          supplier: input.supplier,
          product: input.product,
          collection: input.collection ?? null,
          totalReceived: input.totalReceived,
          createdBy: actor.id,
          qcBy: qcById,
          finalDecision: input.finalDecision ?? null,
          summary: input.summary,
        },
      });
    });

    const row = await loadRow(db, recordId);
    if (!row) throw new AppError(500, "RECORD_LOAD_FAILED", "The record was created but could not be loaded.");
    return detailFromRow(db, row, actor);
  }

  async function updateRecord(
    actor: Actor,
    recordId: string,
    rawInput: unknown,
  ): Promise<ReceivingRecordDetail> {
    assertActiveActor(actor);
    const input = receivingRecordInputSchema.parse(rawInput);

    const existing = await loadRow(db, recordId);
    if (!existing) throw notFound("QC record not found.");
    const access = { createdBy: existing.createdById, qcBy: existing.qcById, status: existing.status };
    if (!canViewRecord(actor, access)) throw notFound("QC record not found.");
    if (!canEditRecord(actor, access)) {
      if (existing.status === "SUBMITTED") {
        throw conflict(
          "Submitted records are read-only. An administrator must reopen the record before editing.",
          "RECORD_LOCKED",
        );
      }
      throw forbidden("You cannot edit this QC record.");
    }

    const qcById = await resolveQcAssignee(actor, input.qcBy, existing.qcById);
    const now = new Date();

    const oldSnapshot: RecordSnapshot = {
      receivingDate: existing.receivingDate,
      supplier: existing.supplier,
      product: existing.product,
      collection: existing.collection,
      totalReceived: existing.totalReceived,
      receivedBy: existing.receivedBy,
      qcBy: existing.qcById,
      finalDecision: existing.finalDecision,
      notes: existing.notes,
      summary: {
        passQuantity: existing.passQuantity,
        reworkQuantity: existing.reworkQuantity,
        rejectQuantity: existing.rejectQuantity,
      },
      checks: await loadChecks(db, recordId),
    };

    const nextSnapshot: RecordSnapshot = {
      receivingDate: input.receivingDate,
      supplier: input.supplier,
      product: input.product,
      collection: input.collection ?? null,
      totalReceived: input.totalReceived,
      receivedBy: input.receivedBy,
      qcBy: qcById,
      finalDecision: input.finalDecision ?? null,
      notes: input.notes ?? null,
      summary: {
        passQuantity: input.summary.passQuantity,
        reworkQuantity: input.summary.reworkQuantity,
        rejectQuantity: input.summary.rejectQuantity,
      },
      checks: orderChecks(
        input.checks.map((check) => ({
          parameterKey: check.parameterKey,
          result: check.result,
          notes: check.notes ?? null,
        })),
      ),
    };

    if (snapshotsEqual(oldSnapshot, nextSnapshot)) {
      return detailFromRow(db, existing, actor);
    }

    await db.transaction(async (tx) => {
      // Re-check status inside the transaction so a concurrent submit cannot be overwritten.
      const updated = await tx
        .update(receivingRecords)
        .set({
          receivingDate: nextSnapshot.receivingDate,
          supplier: nextSnapshot.supplier,
          product: nextSnapshot.product,
          collection: nextSnapshot.collection,
          totalReceived: nextSnapshot.totalReceived,
          receivedBy: nextSnapshot.receivedBy,
          qcBy: nextSnapshot.qcBy,
          finalDecision: nextSnapshot.finalDecision,
          notes: nextSnapshot.notes,
          updatedAt: now,
        })
        .where(
          and(
            eq(receivingRecords.id, recordId),
            eq(receivingRecords.status, existing.status),
          ),
        )
        .returning({ id: receivingRecords.id });
      if (updated.length === 0) {
        throw conflict("The record changed while you were editing. Reload it and try again.", "RECORD_CHANGED");
      }

      await tx
        .update(qcQuantitySummary)
        .set({ ...nextSnapshot.summary, updatedAt: now })
        .where(eq(qcQuantitySummary.receivingId, recordId));

      await tx.delete(qcChecks).where(eq(qcChecks.receivingId, recordId));
      if (nextSnapshot.checks.length > 0) {
        await tx.insert(qcChecks).values(
          nextSnapshot.checks.map((check) => ({
            id: randomUUID(),
            receivingId: recordId,
            parameterKey: check.parameterKey,
            result: check.result,
            notes: check.notes,
            createdAt: now,
            updatedAt: now,
          })),
        );
      }

      await writeAuditLog(tx, {
        actorId: actor.id,
        action: "qc.updated",
        entityType: "qc_record",
        entityId: recordId,
        oldValue: oldSnapshot,
        newValue: nextSnapshot,
      });
    });

    const row = await loadRow(db, recordId);
    if (!row) throw notFound("QC record not found.");
    return detailFromRow(db, row, actor);
  }

  async function notifyRecipients(ids: string[], actorId: string) {
    const uniqueIds = [...new Set(ids)].filter((id) => id !== actorId);
    if (uniqueIds.length === 0) return [];
    return db
      .select({ id: user.id, name: user.name, email: user.email })
      .from(user)
      .where(and(inArray(user.id, uniqueIds), eq(user.isActive, true), eq(user.emailVerified, true)));
  }

  async function submitRecord(actor: Actor, recordId: string): Promise<ReceivingRecordDetail> {
    assertActiveActor(actor);
    const existing = await loadRow(db, recordId);
    if (!existing) throw notFound("QC record not found.");
    const access = { createdBy: existing.createdById, qcBy: existing.qcById, status: existing.status };
    if (!canViewRecord(actor, access)) throw notFound("QC record not found.");
    if (!canSubmitRecord(actor, access)) {
      if (existing.status === "SUBMITTED") {
        throw conflict("This record is already submitted.", "RECORD_ALREADY_SUBMITTED");
      }
      throw forbidden("You cannot submit this QC record.");
    }

    const checks = await loadChecks(db, recordId);
    const summary: QuantitySummaryDto = {
      passQuantity: existing.passQuantity,
      reworkQuantity: existing.reworkQuantity,
      rejectQuantity: existing.rejectQuantity,
    };
    const issues = validateForSubmit({
      totalReceived: existing.totalReceived,
      finalDecision: existing.finalDecision,
      summary,
      checks,
      notes: existing.notes,
    });
    if (issues.length > 0) {
      throw new AppError(
        400,
        "QC_VALIDATION_FAILED",
        "This record is not ready to submit. Fix the highlighted issues and try again.",
        { issues },
      );
    }
    if (!existing.finalDecision) {
      // validateForSubmit already covers this; guard keeps the type narrow.
      throw badRequest("Select a final QC decision before submission.", "QC_VALIDATION_FAILED");
    }
    const finalDecision: FinalDecision = existing.finalDecision;

    const now = new Date();
    await db.transaction(async (tx) => {
      const updated = await tx
        .update(receivingRecords)
        .set({ status: "SUBMITTED", submittedAt: now, updatedAt: now })
        .where(and(eq(receivingRecords.id, recordId), eq(receivingRecords.status, existing.status)))
        .returning({ id: receivingRecords.id });
      if (updated.length === 0) {
        throw conflict("The record changed while you were submitting. Reload it and try again.", "RECORD_CHANGED");
      }
      await writeAuditLog(tx, {
        actorId: actor.id,
        action: "qc.submitted",
        entityType: "qc_record",
        entityId: recordId,
        oldValue: { status: existing.status },
        newValue: {
          status: "SUBMITTED",
          submittedAt: now.toISOString(),
          finalDecision,
          totalReceived: existing.totalReceived,
          ...summary,
        },
      });
    });

    const recipients = await notifyRecipients([existing.createdById, existing.qcById], actor.id);
    if (recipients.length > 0) {
      try {
        await sendQcSubmittedNotifications({
          recordId,
          receivingNumber: existing.receivingNumber,
          supplier: existing.supplier,
          product: existing.product,
          finalDecision,
          totalReceived: existing.totalReceived,
          ...summary,
          actor,
          recipients,
        });
      } catch (error) {
        console.error("[qc] submission notification failed", { recordId, error });
      }
    }

    const row = await loadRow(db, recordId);
    if (!row) throw notFound("QC record not found.");
    return detailFromRow(db, row, actor);
  }

  async function reopenRecord(
    actor: Actor,
    recordId: string,
    rawInput: unknown,
  ): Promise<ReceivingRecordDetail> {
    assertActiveActor(actor);
    if (!isAdminRole(actor.role)) {
      throw forbidden("Only an administrator can reopen a submitted record.");
    }
    const { reason } = reopenRecordSchema.parse(rawInput);

    const existing = await loadRow(db, recordId);
    if (!existing) throw notFound("QC record not found.");
    if (!canReopenRecord(actor, { status: existing.status })) {
      throw conflict("Only submitted records can be reopened.", "INVALID_STATUS");
    }

    const now = new Date();
    await db.transaction(async (tx) => {
      const updated = await tx
        .update(receivingRecords)
        .set({ status: "REOPENED", submittedAt: null, updatedAt: now })
        .where(and(eq(receivingRecords.id, recordId), eq(receivingRecords.status, "SUBMITTED")))
        .returning({ id: receivingRecords.id });
      if (updated.length === 0) {
        throw conflict("Only submitted records can be reopened.", "INVALID_STATUS");
      }
      await writeAuditLog(tx, {
        actorId: actor.id,
        action: "qc.reopened",
        entityType: "qc_record",
        entityId: recordId,
        oldValue: {
          status: "SUBMITTED",
          submittedAt: existing.submittedAt ? existing.submittedAt.toISOString() : null,
        },
        newValue: { status: "REOPENED", reason },
      });
    });

    const recipients = await notifyRecipients([existing.createdById, existing.qcById], actor.id);
    if (recipients.length > 0) {
      try {
        await sendQcReopenedNotifications({
          recordId,
          receivingNumber: existing.receivingNumber,
          actor,
          reason,
          recipients,
        });
      } catch (error) {
        console.error("[qc] reopen notification failed", { recordId, error });
      }
    }

    const row = await loadRow(db, recordId);
    if (!row) throw notFound("QC record not found.");
    return detailFromRow(db, row, actor);
  }

  async function getRecord(actor: Actor, recordId: string): Promise<ReceivingRecordDetail> {
    assertActiveActor(actor);
    const row = await loadRow(db, recordId);
    if (!row) throw notFound("QC record not found.");
    const access = { createdBy: row.createdById, qcBy: row.qcById };
    if (!canViewRecord(actor, access)) {
      // Return 404 so employees cannot probe records that belong to others.
      throw notFound("QC record not found.");
    }
    return detailFromRow(db, row, actor);
  }

  async function listRecords(
    actor: Actor,
    rawQuery: Record<string, unknown> | Partial<RecordListQuery>,
  ): Promise<PagedRecords> {
    assertActiveActor(actor);
    const query = recordListQuerySchema.parse(rawQuery);
    const filter: AnalyticsFilter = {
      ...(query.dateFrom ? { dateFrom: query.dateFrom } : {}),
      ...(query.dateTo ? { dateTo: query.dateTo } : {}),
      ...(query.qcBy ? { qcBy: query.qcBy } : {}),
      ...(query.supplier ? { supplier: query.supplier } : {}),
      ...(query.product ? { product: query.product } : {}),
      ...(query.collection ? { collection: query.collection } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.finalDecision ? { finalDecision: query.finalDecision } : {}),
    };
    const conditions = recordFilterConditions(actor, filter);
    if (query.search) {
      conditions.push(like(receivingRecords.receivingNumber, `%${query.search}%`));
    }
    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const sortColumn = {
      receivingNumber: receivingRecords.receivingNumber,
      receivingDate: receivingRecords.receivingDate,
      supplier: receivingRecords.supplier,
      product: receivingRecords.product,
      totalReceived: receivingRecords.totalReceived,
      status: receivingRecords.status,
      finalDecision: receivingRecords.finalDecision,
      createdAt: receivingRecords.createdAt,
      updatedAt: receivingRecords.updatedAt,
    }[query.sortBy];
    const orderBy = query.sortOrder === "asc" ? asc(sortColumn) : desc(sortColumn);

    const [totalRow] = await db.select({ value: count() }).from(receivingRecords).where(where);
    const total = totalRow?.value ?? 0;

    const rows = await db
      .select(recordSelection)
      .from(receivingRecords)
      .innerJoin(qcQuantitySummary, eq(qcQuantitySummary.receivingId, receivingRecords.id))
      .innerJoin(qcUser, eq(qcUser.id, receivingRecords.qcBy))
      .innerJoin(creatorUser, eq(creatorUser.id, receivingRecords.createdBy))
      .where(where)
      .orderBy(orderBy, desc(receivingRecords.createdAt))
      .limit(query.pageSize)
      .offset((query.page - 1) * query.pageSize);

    return {
      items: rows.map(toListItem),
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    };
  }

  async function getFilterOptions(actor: Actor): Promise<FilterOptions> {
    assertActiveActor(actor);
    const scope = scopeConditions(actor);
    const scopeWhere: SQL | undefined = scope.length > 0 ? and(...scope) : undefined;

    const supplierRows = await db
      .selectDistinct({ supplier: receivingRecords.supplier })
      .from(receivingRecords)
      .where(scopeWhere)
      .orderBy(asc(receivingRecords.supplier));
    const productRows = await db
      .selectDistinct({ product: receivingRecords.product })
      .from(receivingRecords)
      .where(scopeWhere)
      .orderBy(asc(receivingRecords.product));
    const collectionRows = await db
      .selectDistinct({ collection: receivingRecords.collection })
      .from(receivingRecords)
      .where(scopeWhere)
      .orderBy(asc(receivingRecords.collection));
    const employeeRows = await db
      .selectDistinct({ id: qcUser.id, name: qcUser.name })
      .from(receivingRecords)
      .innerJoin(qcUser, eq(qcUser.id, receivingRecords.qcBy))
      .where(scopeWhere)
      .orderBy(asc(qcUser.name));

    return {
      suppliers: supplierRows.map((row) => row.supplier),
      products: productRows.map((row) => row.product),
      collections: collectionRows
        .map((row) => row.collection)
        .filter((value): value is string => typeof value === "string" && value.length > 0),
      employees: employeeRows,
    };
  }

  /** Review history for administrators. Employees never see audit entries. */
  async function getRecordHistory(actor: Actor, recordId: string): Promise<AuditLogEntry[]> {
    assertActiveActor(actor);
    if (!isAdminRole(actor.role)) throw forbidden("Only administrators can view record history.");
    const [record] = await db
      .select({ id: receivingRecords.id })
      .from(receivingRecords)
      .where(eq(receivingRecords.id, recordId))
      .limit(1);
    if (!record) throw notFound("QC record not found.");
    const entries = await listAuditLogsForEntity(db, "qc_record", recordId);
    return entries;
  }

  return {
    createRecord,
    updateRecord,
    submitRecord,
    reopenRecord,
    getRecord,
    listRecords,
    getFilterOptions,
    getRecordHistory,
  };
}

export type QcService = ReturnType<typeof createQcService>;
