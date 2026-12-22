import { eq, gte, lte, or } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import { receivingRecords } from "@/lib/db/schema";
import { canViewAllRecords } from "@/lib/permissions";
import type { AnalyticsFilter } from "@/schemas/qc";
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
  // Only administrators can filter by another QC employee; employee scope
  // already restricts rows to their own records.
  if (filter.qcBy && canViewAllRecords(actor.role)) {
    conditions.push(eq(receivingRecords.qcBy, filter.qcBy));
  }
  return conditions;
}
