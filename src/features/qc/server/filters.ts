import { eq, gte, isNull, lte, or } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import { receivingRecords } from "@/lib/db/schema";
import { canViewAllRecords } from "@/lib/permissions";
import type { AnalyticsFilter } from "@/schemas/qc";
import { QC_FILTER_MINE, QC_FILTER_UNASSIGNED } from "@/types/domain";
import type { Actor } from "@/types/domain";

/** Employees only see records they created or were assigned as QC. */
export function scopeConditions(actor: Actor): SQL[] {
  if (canViewAllRecords(actor.role)) return [];
  return [
    or(eq(receivingRecords.createdBy, actor.id), eq(receivingRecords.qcBy, actor.id)) as SQL,
  ];
}

/**
 * Shared record filters for the record list, dashboard, and reports so every
 * view applies the same rules.
 */
export function recordFilterConditions(actor: Actor, filter: AnalyticsFilter): SQL[] {
  const conditions: SQL[] = [...scopeConditions(actor)];
  if (filter.dateFrom) conditions.push(gte(receivingRecords.receivingDate, filter.dateFrom));
  if (filter.dateTo) conditions.push(lte(receivingRecords.receivingDate, filter.dateTo));
  if (filter.supplier) conditions.push(eq(receivingRecords.supplier, filter.supplier));
  if (filter.product) conditions.push(eq(receivingRecords.product, filter.product));
  if (filter.collection) conditions.push(eq(receivingRecords.collection, filter.collection));
  if (filter.status) conditions.push(eq(receivingRecords.status, filter.status));
  if (filter.finalDecision) conditions.push(eq(receivingRecords.finalDecision, filter.finalDecision));
  // "My records" and "Unassigned" work for every role. Other employee ids are
  // only available to administrators; employee scope already limits rows to
  // their own records.
  if (filter.qcBy === QC_FILTER_MINE) {
    conditions.push(
      or(eq(receivingRecords.createdBy, actor.id), eq(receivingRecords.qcBy, actor.id)) as SQL,
    );
  } else if (filter.qcBy === QC_FILTER_UNASSIGNED) {
    conditions.push(isNull(receivingRecords.qcBy));
  } else if (filter.qcBy && canViewAllRecords(actor.role)) {
    conditions.push(eq(receivingRecords.qcBy, filter.qcBy));
  }
  return conditions;
}
