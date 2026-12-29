import { and, asc, count, desc, eq, inArray, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { format } from "date-fns";
import type { Database } from "@/lib/db/client";
import { inspectionParameters, qcChecks, qcQuantitySummary, receivingRecords, user } from "@/lib/db/schema";
import { forbidden } from "@/lib/errors";
import { canAccessReports } from "@/lib/permissions";
import { analyticsFilterSchema, reportQuerySchema } from "@/schemas/qc";
import type { AnalyticsFilter, ReportQuery, ReportType } from "@/schemas/qc";
import type { Actor } from "@/types/domain";
import { FINAL_DECISION_META, RECORD_STATUS_META, getParameterLabel } from "@/features/qc/constants";
import { recordFilterConditions } from "@/features/qc/server/filters";
import { aggregateRecordStats, num, rate } from "@/features/qc/server/stats";
import type { KpiSummary } from "@/features/qc/server/stats";

export type ReportCell = string | number;

export interface ReportColumn {
  key: string;
  label: string;
  align?: "left" | "right";
}

export interface ReportTable {
  columns: ReportColumn[];
  rows: Array<Record<string, ReportCell>>;
}

export interface ReportResult {
  type: ReportType;
  title: string;
  generatedAt: string;
  generatedBy: string;
  filterSummary: string[];
  totals: KpiSummary;
  table: ReportTable;
  issueNotes: Array<{ receivingNumber: string; parameter: string; notes: string }>;
  truncated: boolean;
}

const MAX_RECORD_ROWS = 5000;

const REPORT_TITLES: Record<ReportType, string> = {
  records: "QC Records Report",
  employees: "Employee Performance Report",
  suppliers: "Supplier Quality Report",
  daily: "Daily QC Report",
};

const qcUser = alias(user, "report_qc_user");
const creatorUser = alias(user, "report_creator_user");

export function createReportService({ db }: { db: Database }) {
  async function buildFilterSummary(filter: AnalyticsFilter, ids?: string[]): Promise<string[]> {
    const lines: string[] = [];
    if (ids && ids.length > 0) {
      lines.push(`Selected records: ${ids.length}`);
    }
    if (filter.dateFrom || filter.dateTo) {
      lines.push(`Receiving date: ${filter.dateFrom ?? "start"} to ${filter.dateTo ?? "latest"}`);
    }
    if (filter.qcBy) {
      const [employee] = await db
        .select({ name: user.name })
        .from(user)
        .where(eq(user.id, filter.qcBy))
        .limit(1);
      lines.push(`QC employee: ${employee?.name ?? filter.qcBy}`);
    }
    if (filter.supplier) lines.push(`Supplier: ${filter.supplier}`);
    if (filter.product) lines.push(`Product: ${filter.product}`);
    if (filter.category) lines.push(`Category: ${filter.category}`);
    if (filter.status) lines.push(`Status: ${RECORD_STATUS_META[filter.status].label}`);
    if (filter.finalDecision) {
      lines.push(`Final decision: ${FINAL_DECISION_META[filter.finalDecision].label}`);
    }
    return lines;
  }

  async function buildReportForQuery(
    actor: Actor,
    query: ReportQuery,
    options?: { ids?: string[] },
  ): Promise<ReportResult> {
    const filterIds = options?.ids && options.ids.length > 0 ? [...new Set(options.ids)] : undefined;
    const filter: AnalyticsFilter = {
      ...(query.dateFrom ? { dateFrom: query.dateFrom } : {}),
      ...(query.dateTo ? { dateTo: query.dateTo } : {}),
      ...(query.qcBy ? { qcBy: query.qcBy } : {}),
      ...(query.supplier ? { supplier: query.supplier } : {}),
      ...(query.product ? { product: query.product } : {}),
      ...(query.category ? { category: query.category } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.finalDecision ? { finalDecision: query.finalDecision } : {}),
    };
    const conditions = recordFilterConditions(actor, filter);
    if (filterIds) conditions.push(inArray(receivingRecords.id, filterIds));
    const where: SQL | undefined = conditions.length > 0 ? and(...conditions) : undefined;

    const totals = await aggregateRecordStats(db, where);
    const filterSummary = await buildFilterSummary(filter, filterIds);
    const generatedAt = new Date().toISOString();

    if (query.type === "employees") {
      const rows = await db
        .select({
          id: qcUser.id,
          name: qcUser.name,
          records: count(),
          submitted: sql<number>`coalesce(sum(case when ${receivingRecords.status} = 'SUBMITTED' then 1 else 0 end), 0)`,
          totalReceived: sql<number>`coalesce(sum(${receivingRecords.totalReceived}), 0)`,
          pass: sql<number>`coalesce(sum(${qcQuantitySummary.passQuantity}), 0)`,
          rework: sql<number>`coalesce(sum(${qcQuantitySummary.reworkQuantity}), 0)`,
          reject: sql<number>`coalesce(sum(${qcQuantitySummary.rejectQuantity}), 0)`,
        })
        .from(receivingRecords)
        .innerJoin(qcQuantitySummary, eq(qcQuantitySummary.receivingId, receivingRecords.id))
        .leftJoin(qcUser, eq(qcUser.id, receivingRecords.qcBy))
        .where(where)
        .groupBy(qcUser.id, qcUser.name)
        .orderBy(desc(count()), asc(qcUser.name));

      const table: ReportTable = {
        columns: [
          { key: "employee", label: "Employee" },
          { key: "records", label: "Records", align: "right" },
          { key: "submitted", label: "Submitted", align: "right" },
          { key: "totalReceived", label: "Total Inspected", align: "right" },
          { key: "pass", label: "PASS", align: "right" },
          { key: "rework", label: "REWORK", align: "right" },
          { key: "reject", label: "REJECT", align: "right" },
          { key: "passRate", label: "Pass Rate %", align: "right" },
          { key: "defectRate", label: "Defect Rate %", align: "right" },
        ],
        rows: rows.map((row) => {
          const totalReceived = num(row.totalReceived);
          const pass = num(row.pass);
          const reject = num(row.reject);
          return {
            employee: row.name ?? "Unassigned",
            records: num(row.records),
            submitted: num(row.submitted),
            totalReceived,
            pass,
            rework: num(row.rework),
            reject,
            passRate: rate(pass, totalReceived),
            defectRate: rate(reject, totalReceived),
          };
        }),
      };

      return {
        type: query.type,
        title: REPORT_TITLES[query.type],
        generatedAt,
        generatedBy: actor.name,
        filterSummary,
        totals,
        table,
        issueNotes: [],
        truncated: false,
      };
    }

    if (query.type === "suppliers") {
      const rows = await db
        .select({
          supplier: receivingRecords.supplier,
          records: count(),
          totalReceived: sql<number>`coalesce(sum(${receivingRecords.totalReceived}), 0)`,
          pass: sql<number>`coalesce(sum(${qcQuantitySummary.passQuantity}), 0)`,
          rework: sql<number>`coalesce(sum(${qcQuantitySummary.reworkQuantity}), 0)`,
          reject: sql<number>`coalesce(sum(${qcQuantitySummary.rejectQuantity}), 0)`,
        })
        .from(receivingRecords)
        .innerJoin(qcQuantitySummary, eq(qcQuantitySummary.receivingId, receivingRecords.id))
        .where(where)
        .groupBy(receivingRecords.supplier)
        .orderBy(desc(sql`coalesce(sum(${receivingRecords.totalReceived}), 0)`), asc(receivingRecords.supplier));

      const table: ReportTable = {
        columns: [
          { key: "supplier", label: "Supplier" },
          { key: "records", label: "Records", align: "right" },
          { key: "totalReceived", label: "Total Received", align: "right" },
          { key: "pass", label: "PASS", align: "right" },
          { key: "rework", label: "REWORK", align: "right" },
          { key: "reject", label: "REJECT", align: "right" },
          { key: "passRate", label: "Pass Rate %", align: "right" },
          { key: "rejectRate", label: "Reject Rate %", align: "right" },
        ],
        rows: rows.map((row) => {
          const totalReceived = num(row.totalReceived);
          const pass = num(row.pass);
          const reject = num(row.reject);
          return {
            supplier: row.supplier,
            records: num(row.records),
            totalReceived,
            pass,
            rework: num(row.rework),
            reject,
            passRate: rate(pass, totalReceived),
            rejectRate: rate(reject, totalReceived),
          };
        }),
      };

      return {
        type: query.type,
        title: REPORT_TITLES[query.type],
        generatedAt,
        generatedBy: actor.name,
        filterSummary,
        totals,
        table,
        issueNotes: [],
        truncated: false,
      };
    }

    if (query.type === "daily") {
      const rows = await db
        .select({
          date: receivingRecords.receivingDate,
          records: count(),
          submitted: sql<number>`coalesce(sum(case when ${receivingRecords.status} = 'SUBMITTED' then 1 else 0 end), 0)`,
          totalReceived: sql<number>`coalesce(sum(${receivingRecords.totalReceived}), 0)`,
          pass: sql<number>`coalesce(sum(${qcQuantitySummary.passQuantity}), 0)`,
          rework: sql<number>`coalesce(sum(${qcQuantitySummary.reworkQuantity}), 0)`,
          reject: sql<number>`coalesce(sum(${qcQuantitySummary.rejectQuantity}), 0)`,
        })
        .from(receivingRecords)
        .innerJoin(qcQuantitySummary, eq(qcQuantitySummary.receivingId, receivingRecords.id))
        .where(where)
        .groupBy(receivingRecords.receivingDate)
        .orderBy(asc(receivingRecords.receivingDate));

      const table: ReportTable = {
        columns: [
          { key: "date", label: "Receiving Date" },
          { key: "records", label: "Records", align: "right" },
          { key: "submitted", label: "Submitted", align: "right" },
          { key: "totalReceived", label: "Total Received", align: "right" },
          { key: "pass", label: "PASS", align: "right" },
          { key: "rework", label: "REWORK", align: "right" },
          { key: "reject", label: "REJECT", align: "right" },
          { key: "passRate", label: "Pass Rate %", align: "right" },
        ],
        rows: rows.map((row) => {
          const totalReceived = num(row.totalReceived);
          return {
            date: row.date,
            records: num(row.records),
            submitted: num(row.submitted),
            totalReceived,
            pass: num(row.pass),
            rework: num(row.rework),
            reject: num(row.reject),
            passRate: rate(num(row.pass), totalReceived),
          };
        }),
      };

      return {
        type: query.type,
        title: REPORT_TITLES[query.type],
        generatedAt,
        generatedBy: actor.name,
        filterSummary,
        totals,
        table,
        issueNotes: [],
        truncated: false,
      };
    }

    // Records report
    const limit = MAX_RECORD_ROWS + 1;
    const recordRows = await db
      .select({
        id: receivingRecords.id,
        receivingNumber: receivingRecords.receivingNumber,
        receivingDate: receivingRecords.receivingDate,
        supplier: receivingRecords.supplier,
        product: receivingRecords.product,
        category: receivingRecords.category,
        color: receivingRecords.color,
        size: receivingRecords.size,
        qcByName: qcUser.name,
        createdByName: creatorUser.name,
        totalReceived: receivingRecords.totalReceived,
        passQuantity: qcQuantitySummary.passQuantity,
        reworkQuantity: qcQuantitySummary.reworkQuantity,
        rejectQuantity: qcQuantitySummary.rejectQuantity,
        finalDecision: receivingRecords.finalDecision,
        status: receivingRecords.status,
      })
      .from(receivingRecords)
      .innerJoin(qcQuantitySummary, eq(qcQuantitySummary.receivingId, receivingRecords.id))
      .leftJoin(qcUser, eq(qcUser.id, receivingRecords.qcBy))
      .innerJoin(creatorUser, eq(creatorUser.id, receivingRecords.createdBy))
      .where(where)
      .orderBy(desc(receivingRecords.receivingDate), desc(receivingRecords.createdAt))
      .limit(limit);

    const truncated = recordRows.length > MAX_RECORD_ROWS;
    const rows = truncated ? recordRows.slice(0, MAX_RECORD_ROWS) : recordRows;

    const issueRows = await db
      .select({
        receivingId: qcChecks.receivingId,
        parameterKey: qcChecks.parameterKey,
        notes: qcChecks.notes,
        receivingNumber: receivingRecords.receivingNumber,
      })
      .from(qcChecks)
      .innerJoin(receivingRecords, eq(receivingRecords.id, qcChecks.receivingId))
      .where(where ? and(where, eq(qcChecks.result, "ISSUE")) : eq(qcChecks.result, "ISSUE"));

    const customLabels = new Map<string, string>(
      (
        await db
          .select({ key: inspectionParameters.key, label: inspectionParameters.label })
          .from(inspectionParameters)
      ).map((row) => [row.key, row.label]),
    );

    const issueCountByRecord = new Map<string, number>();
    const issueNotes: ReportResult["issueNotes"] = [];
    for (const issue of issueRows) {
      issueCountByRecord.set(issue.receivingId, (issueCountByRecord.get(issue.receivingId) ?? 0) + 1);
      issueNotes.push({
        receivingNumber: issue.receivingNumber,
        parameter: customLabels.get(issue.parameterKey) ?? getParameterLabel(issue.parameterKey),
        notes: issue.notes ?? "",
      });
    }

    const table: ReportTable = {
      columns: [
        { key: "receivingNumber", label: "Receiving No." },
        { key: "receivingDate", label: "Date" },
        { key: "supplier", label: "Supplier" },
        { key: "product", label: "Product" },
        { key: "category", label: "Category" },
        { key: "color", label: "Color" },
        { key: "size", label: "Size" },
        { key: "qcBy", label: "QC By" },
        { key: "totalReceived", label: "Total", align: "right" },
        { key: "pass", label: "PASS", align: "right" },
        { key: "rework", label: "REWORK", align: "right" },
        { key: "reject", label: "REJECT", align: "right" },
        { key: "finalDecision", label: "Decision" },
        { key: "status", label: "Status" },
        { key: "issues", label: "Issues", align: "right" },
      ],
      rows: rows.map((row) => ({
        receivingNumber: row.receivingNumber,
        receivingDate: row.receivingDate,
        supplier: row.supplier,
        product: row.product,
        category: row.category ?? "—",
        color: row.color ?? "—",
        size: row.size ?? "—",
        qcBy: row.qcByName ?? "—",
        totalReceived: row.totalReceived,
        pass: row.passQuantity,
        rework: row.reworkQuantity,
        reject: row.rejectQuantity,
        finalDecision: row.finalDecision ? FINAL_DECISION_META[row.finalDecision].label : "—",
        status: RECORD_STATUS_META[row.status].label,
        issues: issueCountByRecord.get(row.id) ?? 0,
      })),
    };

    return {
      type: query.type,
      title: REPORT_TITLES[query.type],
      generatedAt,
      generatedBy: actor.name,
      filterSummary,
      totals,
      table,
      issueNotes,
      truncated,
    };
  }

  /** Full report (records, employees, suppliers, daily). Administrators only. */
  async function buildReport(actor: Actor, rawQuery: Record<string, unknown>): Promise<ReportResult> {
    if (!actor.isActive) throw forbidden("Your account is inactive.");
    if (!canAccessReports(actor.role)) throw forbidden("You do not have permission to view reports.");
    const query = reportQuerySchema.parse(rawQuery);
    return buildReportForQuery(actor, query);
  }

  /**
   * Scoped records report for the receiving list export. Employees may export
   * only records visible to them; administrators get every matching record.
   */
  async function buildRecordsReport(
    actor: Actor,
    rawFilter: Record<string, unknown>,
    options?: { ids?: string[] },
  ): Promise<ReportResult> {
    if (!actor.isActive) throw forbidden("Your account is inactive.");
    const filter = analyticsFilterSchema.parse(rawFilter);
    return buildReportForQuery(actor, { ...filter, type: "records" }, options);
  }

  return { buildReport, buildRecordsReport };
}

export function reportFilename(report: ReportResult, extension: "xlsx" | "pdf"): string {
  const stamp = format(new Date(report.generatedAt), "yyyyMMdd-HHmm");
  return `qcms-${report.type}-report-${stamp}.${extension}`;
}
