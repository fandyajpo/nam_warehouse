import { count, eq, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import type { Database, DbExecutor } from "@/lib/db/client";
import { qcQuantitySummary, receivingRecords } from "@/lib/db/schema";

export interface KpiSummary {
  totalRecords: number;
  totalReceived: number;
  totalPass: number;
  totalRework: number;
  totalReject: number;
  submittedRecords: number;
  draftRecords: number;
  reopenedRecords: number;
  completionRate: number;
}

export function num(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function rate(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((part / total) * 1000) / 10;
}

/** Aggregate totals over the records that match `where`. Shared by dashboard and reports. */
export async function aggregateRecordStats(
  db: Database | DbExecutor,
  where: SQL | undefined,
): Promise<KpiSummary> {
  const [row] = await db
    .select({
      totalRecords: count(),
      totalReceived: sql<number>`coalesce(sum(${receivingRecords.totalReceived}), 0)`,
      totalPass: sql<number>`coalesce(sum(${qcQuantitySummary.passQuantity}), 0)`,
      totalRework: sql<number>`coalesce(sum(${qcQuantitySummary.reworkQuantity}), 0)`,
      totalReject: sql<number>`coalesce(sum(${qcQuantitySummary.rejectQuantity}), 0)`,
      submittedRecords: sql<number>`coalesce(sum(case when ${receivingRecords.status} = 'SUBMITTED' then 1 else 0 end), 0)`,
      draftRecords: sql<number>`coalesce(sum(case when ${receivingRecords.status} = 'DRAFT' then 1 else 0 end), 0)`,
      reopenedRecords: sql<number>`coalesce(sum(case when ${receivingRecords.status} = 'REOPENED' then 1 else 0 end), 0)`,
    })
    .from(receivingRecords)
    .innerJoin(qcQuantitySummary, eq(qcQuantitySummary.receivingId, receivingRecords.id))
    .where(where);

  const totalRecords = num(row?.totalRecords);
  const submittedRecords = num(row?.submittedRecords);
  return {
    totalRecords,
    totalReceived: num(row?.totalReceived),
    totalPass: num(row?.totalPass),
    totalRework: num(row?.totalRework),
    totalReject: num(row?.totalReject),
    submittedRecords,
    draftRecords: num(row?.draftRecords),
    reopenedRecords: num(row?.reopenedRecords),
    completionRate: rate(submittedRecords, totalRecords),
  };
}
