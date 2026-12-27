import { and, count, desc, eq, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import type { Database } from "@/lib/db/client";
import { qcQuantitySummary, receivingRecords, user } from "@/lib/db/schema";
import { forbidden } from "@/lib/errors";
import { canAccessAdminDashboard } from "@/lib/permissions";
import { dashboardQuerySchema } from "@/schemas/qc";
import type { AnalyticsFilter } from "@/schemas/qc";
import type { Actor } from "@/types/domain";
import { recordFilterConditions } from "@/features/qc/server/filters";
import { createQcService } from "@/features/qc/server/qc-service";
import type { ReceivingRecordListItem } from "@/features/qc/server/qc-service";
import { aggregateRecordStats, num } from "@/features/qc/server/stats";
import type { KpiSummary } from "@/features/qc/server/stats";

export type { KpiSummary } from "@/features/qc/server/stats";

export interface SeriesPoint {
  date: string;
  records: number;
  totalReceived: number;
  pass: number;
  rework: number;
  reject: number;
}

export interface EmployeeActivityRow {
  id: string;
  name: string;
  records: number;
  totalReceived: number;
  pass: number;
  rework: number;
  reject: number;
  submitted: number;
}

export interface Distribution {
  pass: number;
  rework: number;
  reject: number;
}

export interface DashboardData {
  scope: "admin" | "employee";
  kpis: KpiSummary;
  distribution: Distribution;
  dailyActivity: SeriesPoint[];
  monthlyTrends: SeriesPoint[];
  employeeActivity: EmployeeActivityRow[];
  recentRecords: ReceivingRecordListItem[];
}

const qcUser = alias(user, "dashboard_qc_user");

export function createDashboardService({ db }: { db: Database }) {
  async function aggregate(where: SQL | undefined): Promise<KpiSummary> {
    return aggregateRecordStats(db, where);
  }

  function baseColumns() {
    return {
      records: count(),
      totalReceived: sql<number>`coalesce(sum(${receivingRecords.totalReceived}), 0)`,
      pass: sql<number>`coalesce(sum(${qcQuantitySummary.passQuantity}), 0)`,
      rework: sql<number>`coalesce(sum(${qcQuantitySummary.reworkQuantity}), 0)`,
      reject: sql<number>`coalesce(sum(${qcQuantitySummary.rejectQuantity}), 0)`,
    };
  }

  function mapSeries(rows: Array<{ date: string; records: number; totalReceived: unknown; pass: unknown; rework: unknown; reject: unknown }>): SeriesPoint[] {
    return rows.map((row) => ({
      date: row.date,
      records: num(row.records),
      totalReceived: num(row.totalReceived),
      pass: num(row.pass),
      rework: num(row.rework),
      reject: num(row.reject),
    }));
  }

  async function getDashboard(actor: Actor, rawQuery: Record<string, unknown>): Promise<DashboardData> {
    if (!actor.isActive) throw forbidden("Your account is inactive.");
    const filter: AnalyticsFilter = dashboardQuerySchema.parse(rawQuery);
    const isAdminDashboard = canAccessAdminDashboard(actor.role);
    const conditions = recordFilterConditions(actor, filter);
    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const kpis = await aggregate(where);

    const dailyRows = await db
      .select({ date: receivingRecords.receivingDate, ...baseColumns() })
      .from(receivingRecords)
      .innerJoin(qcQuantitySummary, eq(qcQuantitySummary.receivingId, receivingRecords.id))
      .where(where)
      .groupBy(receivingRecords.receivingDate)
      .orderBy(desc(receivingRecords.receivingDate))
      .limit(isAdminDashboard ? 120 : 90);
    const dailyActivity = mapSeries(dailyRows).reverse();

    const monthExpr = sql<string>`substr(${receivingRecords.receivingDate}, 1, 7)`;
    const monthlyRows = await db
      .select({ date: monthExpr, ...baseColumns() })
      .from(receivingRecords)
      .innerJoin(qcQuantitySummary, eq(qcQuantitySummary.receivingId, receivingRecords.id))
      .where(where)
      .groupBy(monthExpr)
      .orderBy(desc(monthExpr))
      .limit(24);
    const monthlyTrends = mapSeries(monthlyRows).reverse();

    let employeeActivity: EmployeeActivityRow[] = [];
    if (isAdminDashboard) {
      const rows = await db
        .select({
          id: qcUser.id,
          name: qcUser.name,
          records: count(),
          totalReceived: sql<number>`coalesce(sum(${receivingRecords.totalReceived}), 0)`,
          pass: sql<number>`coalesce(sum(${qcQuantitySummary.passQuantity}), 0)`,
          rework: sql<number>`coalesce(sum(${qcQuantitySummary.reworkQuantity}), 0)`,
          reject: sql<number>`coalesce(sum(${qcQuantitySummary.rejectQuantity}), 0)`,
          submitted: sql<number>`coalesce(sum(case when ${receivingRecords.status} = 'SUBMITTED' then 1 else 0 end), 0)`,
        })
        .from(receivingRecords)
        .innerJoin(qcQuantitySummary, eq(qcQuantitySummary.receivingId, receivingRecords.id))
        .leftJoin(qcUser, eq(qcUser.id, receivingRecords.qcBy))
        .where(where)
        .groupBy(qcUser.id, qcUser.name)
        .orderBy(desc(count()));
      employeeActivity = rows.map((row) => ({
        id: row.id ?? "unassigned",
        name: row.name ?? "Unassigned",
        records: num(row.records),
        totalReceived: num(row.totalReceived),
        pass: num(row.pass),
        rework: num(row.rework),
        reject: num(row.reject),
        submitted: num(row.submitted),
      }));
    }

    const recent = await createQcService({ db }).listRecords(actor, {
      ...filter,
      page: 1,
      pageSize: 5,
      sortBy: "createdAt",
      sortOrder: "desc",
    });

    return {
      scope: isAdminDashboard ? "admin" : "employee",
      kpis,
      distribution: {
        pass: kpis.totalPass,
        rework: kpis.totalRework,
        reject: kpis.totalReject,
      },
      dailyActivity,
      monthlyTrends: isAdminDashboard ? monthlyTrends : [],
      employeeActivity,
      recentRecords: recent.items,
    };
  }

  return { getDashboard };
}

export type DashboardService = ReturnType<typeof createDashboardService>;
