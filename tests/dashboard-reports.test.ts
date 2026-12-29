import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  asActor,
  captureAppError,
  createTestContext,
  seedUser,
} from "./helpers/fixtures";
import type { SeededUser, TestContext } from "./helpers/fixtures";
import { createQcService } from "@/features/qc/server/qc-service";
import type { QcService, ReceivingRecordDetail } from "@/features/qc/server/qc-service";
import { createDashboardService } from "@/features/dashboard/server/dashboard-service";
import type { DashboardService } from "@/features/dashboard/server/dashboard-service";
import { createReportService, reportFilename } from "@/features/reports/server/report-service";
import type { ReportResult } from "@/features/reports/server/report-service";

type ReportService = ReturnType<typeof createReportService>;
import { renderReportExcel } from "@/features/reports/server/excel-export";
import { renderReportPdf } from "@/features/reports/server/pdf-export";
import { PARAMETER_KEYS } from "@/types/domain";
import type { Actor } from "@/types/domain";

let ctx: TestContext;
let qc: QcService;
let dashboard: DashboardService;
let reports: ReportService;
let admin: SeededUser;
let employee1: SeededUser;
let employee2: SeededUser;

function allOkChecks() {
  return PARAMETER_KEYS.map((parameterKey) => ({ parameterKey, result: "OK" as const }));
}

function checksWithColorIssue() {
  return PARAMETER_KEYS.map((parameterKey) =>
    parameterKey === "color"
      ? { parameterKey, result: "ISSUE" as const, notes: "Uneven dye on two units" }
      : { parameterKey, result: "OK" as const },
  );
}

function input(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    receivingDate: "2026-02-01",
    supplier: "Alpha",
    product: "Bag",
    category: "BAG",
    color: "BROWN",
    size: "M",
    totalReceived: 10,
    receivedBy: "Rina",
    notes: "Standard inspection.",
    summary: { passQuantity: 10, reworkQuantity: 0, rejectQuantity: 0 },
    checks: allOkChecks(),
    finalDecision: "PASS",
    ...overrides,
  };
}

async function createSubmittedDraft(
  creator: Actor,
  submitter: Actor,
  data: Record<string, unknown>,
): Promise<ReceivingRecordDetail> {
  const draft = await qc.createRecord(creator, data);
  return qc.submitRecord(submitter, draft.id);
}

function startsWithBytes(bytes: Uint8Array, signature: number[]): boolean {
  return signature.every((byte, index) => bytes[index] === byte);
}

function rowBy(table: ReportResult["table"], key: string, value: string): Record<string, string | number> | undefined {
  return table.rows.find((row) => row[key] === value);
}

beforeAll(async () => {
  ctx = await createTestContext();
  qc = createQcService({ db: ctx.db });
  dashboard = createDashboardService({ db: ctx.db });
  reports = createReportService({ db: ctx.db });

  admin = await seedUser(ctx.db, { name: "Andi Admin", email: "admin@example.com", role: "ADMIN" });
  employee1 = await seedUser(ctx.db, { name: "Ayu Lestari", email: "ayu@example.com", role: "EMPLOYEE" });
  employee2 = await seedUser(ctx.db, { name: "Budi Santoso", email: "budi@example.com", role: "EMPLOYEE" });

  // R1 — Ayu, Alpha, Bag, 10 PASS, submitted.
  await createSubmittedDraft(asActor(employee1), asActor(employee1), input());
  // R2 — admin creates, Budi is QC, Alpha, Shoe, PARTIAL PASS (6/2/2), one ISSUE note, submitted by Budi.
  await createSubmittedDraft(
    asActor(admin),
    asActor(employee2),
    input({
      supplier: "Alpha",
      product: "Shoe",
      category: "SHOES",
      color: "BLACK",
      summary: { passQuantity: 6, reworkQuantity: 2, rejectQuantity: 2 },
      checks: checksWithColorIssue(),
      finalDecision: "PARTIAL_PASS",
      qcBy: employee2.id,
      notes: "Two units held for color check.",
    }),
  );
  // R3 — Ayu, Beta, Bag, 5 REJECT, submitted on 2026-02-15.
  await createSubmittedDraft(
    asActor(employee1),
    asActor(employee1),
    input({
      receivingDate: "2026-02-15",
      supplier: "Beta",
      product: "Bag",
      totalReceived: 5,
      summary: { passQuantity: 0, reworkQuantity: 0, rejectQuantity: 5 },
      finalDecision: "REJECT",
    }),
  );
  // R4 — Ayu, Beta, Belt, 4 PASS, left as DRAFT on 2026-03-02.
  await qc.createRecord(
    asActor(employee1),
    input({
      receivingDate: "2026-03-02",
      supplier: "Beta",
      product: "Belt",
      category: "OTHER",
      totalReceived: 4,
      summary: { passQuantity: 4, reworkQuantity: 0, rejectQuantity: 0 },
    }),
  );
});

afterAll(async () => {
  await ctx.close();
});

describe("admin dashboard", () => {
  it("aggregates KPIs, charts and employee activity over all records", async () => {
    const data = await dashboard.getDashboard(asActor(admin), {});

    expect(data.scope).toBe("admin");
    expect(data.kpis).toMatchObject({
      totalRecords: 4,
      totalReceived: 29,
      totalPass: 20,
      totalRework: 2,
      totalReject: 7,
      submittedRecords: 3,
      draftRecords: 1,
      reopenedRecords: 0,
      completionRate: 75,
    });
    expect(data.kpis.completionRate).toBe(75);
    expect(data.distribution).toEqual({ pass: 20, rework: 2, reject: 7 });

    expect(data.dailyActivity.map((point) => point.date)).toEqual([
      "2026-02-01",
      "2026-02-15",
      "2026-03-02",
    ]);
    expect(data.dailyActivity[0]).toMatchObject({
      date: "2026-02-01",
      records: 2,
      totalReceived: 20,
      pass: 16,
      rework: 2,
      reject: 2,
    });
    expect(data.dailyActivity[2]).toMatchObject({ date: "2026-03-02", records: 1, pass: 4 });

    expect(data.monthlyTrends.map((point) => point.date)).toEqual(["2026-02", "2026-03"]);
    expect(data.monthlyTrends[0]).toMatchObject({ records: 3, totalReceived: 25, pass: 16, reject: 7 });
    expect(data.monthlyTrends[1]).toMatchObject({ records: 1, totalReceived: 4, pass: 4 });

    expect(data.employeeActivity).toEqual([
      {
        id: employee1.id,
        name: "Ayu Lestari",
        records: 3,
        totalReceived: 19,
        pass: 14,
        rework: 0,
        reject: 5,
        submitted: 2,
      },
      {
        id: employee2.id,
        name: "Budi Santoso",
        records: 1,
        totalReceived: 10,
        pass: 6,
        rework: 2,
        reject: 2,
        submitted: 1,
      },
    ]);
    expect(data.recentRecords).toHaveLength(4);
  });

  it("applies every dashboard filter consistently", async () => {
    const supplier = await dashboard.getDashboard(asActor(admin), { supplier: "Alpha" });
    expect(supplier.kpis).toMatchObject({
      totalRecords: 2,
      totalReceived: 20,
      totalPass: 16,
      totalRework: 2,
      totalReject: 2,
      submittedRecords: 2,
      completionRate: 100,
    });
    expect(supplier.dailyActivity).toHaveLength(1);
    expect(supplier.dailyActivity[0]).toMatchObject({ date: "2026-02-01", records: 2 });
    expect(supplier.employeeActivity.map((row) => row.name).sort()).toEqual(["Ayu Lestari", "Budi Santoso"]);
    expect(supplier.recentRecords).toHaveLength(2);

    const byQc = await dashboard.getDashboard(asActor(admin), { qcBy: employee2.id });
    expect(byQc.kpis.totalRecords).toBe(1);
    expect(byQc.kpis.totalReceived).toBe(10);
    expect(byQc.employeeActivity).toHaveLength(1);
    expect(byQc.employeeActivity[0]?.id).toBe(employee2.id);

    const byDate = await dashboard.getDashboard(asActor(admin), {
      dateFrom: "2026-02-10",
      dateTo: "2026-02-28",
    });
    expect(byDate.kpis).toMatchObject({ totalRecords: 1, totalReceived: 5, totalReject: 5, completionRate: 100 });
    expect(byDate.dailyActivity.map((point) => point.date)).toEqual(["2026-02-15"]);

    const byStatus = await dashboard.getDashboard(asActor(admin), { status: "DRAFT" });
    expect(byStatus.kpis).toMatchObject({ totalRecords: 1, submittedRecords: 0, completionRate: 0 });

    const byDecision = await dashboard.getDashboard(asActor(admin), { finalDecision: "REJECT" });
    expect(byDecision.kpis).toMatchObject({ totalRecords: 1, totalReceived: 5, totalReject: 5 });

    const byProduct = await dashboard.getDashboard(asActor(admin), { product: "Bag" });
    expect(byProduct.kpis.totalRecords).toBe(2);

    const byCategory = await dashboard.getDashboard(asActor(admin), { category: "BAG" });
    expect(byCategory.kpis.totalRecords).toBe(2);
    expect(byCategory.recentRecords.every((record) => record.category === "BAG")).toBe(true);

    const noMatch = await dashboard.getDashboard(asActor(admin), { supplier: "Nobody" });
    expect(noMatch.kpis.totalRecords).toBe(0);
    expect(noMatch.kpis.completionRate).toBe(0);
    expect(noMatch.employeeActivity).toEqual([]);
    expect(noMatch.recentRecords).toEqual([]);
  });

  it("returns the same totals for the dashboard and the records report with identical filters", async () => {
    const filter = { supplier: "Alpha", dateFrom: "2026-02-01", dateTo: "2026-02-28" };
    const dash = await dashboard.getDashboard(asActor(admin), filter);
    const report = await reports.buildReport(asActor(admin), { type: "records", ...filter });
    expect(dash.kpis).toEqual(report.totals);

    const dashAll = await dashboard.getDashboard(asActor(admin), {});
    const reportAll = await reports.buildReport(asActor(admin), { type: "records" });
    expect(dashAll.kpis).toEqual(reportAll.totals);
  });
});

describe("employee dashboard", () => {
  it("shows only the employee's own records and hides admin-only panels", async () => {
    const data = await dashboard.getDashboard(asActor(employee1), {});
    expect(data.scope).toBe("employee");
    expect(data.kpis).toMatchObject({
      totalRecords: 3,
      totalReceived: 19,
      totalPass: 14,
      totalRework: 0,
      totalReject: 5,
      submittedRecords: 2,
      draftRecords: 1,
      completionRate: 66.7,
    });
    expect(data.employeeActivity).toEqual([]);
    expect(data.monthlyTrends).toEqual([]);
    expect(data.recentRecords).toHaveLength(3);
    expect(data.recentRecords.every((record) => record.createdBy.id === employee1.id || record.qcBy?.id === employee1.id)).toBe(true);
    expect(data.recentRecords.some((record) => record.product === "Shoe")).toBe(false);
  });

  it("ignores qcBy filters that target another employee and applies the rest", async () => {
    const own = await dashboard.getDashboard(asActor(employee1), {});
    const spoofed = await dashboard.getDashboard(asActor(employee1), { qcBy: employee2.id });
    expect(spoofed.kpis).toEqual(own.kpis);

    const alphaOnly = await dashboard.getDashboard(asActor(employee1), { supplier: "Alpha" });
    expect(alphaOnly.kpis).toMatchObject({ totalRecords: 1, totalReceived: 10, totalPass: 10 });
    expect(alphaOnly.recentRecords.every((record) => record.supplier === "Alpha")).toBe(true);
  });

  it("blocks inactive accounts from the dashboard", async () => {
    const inactive = { ...asActor(employee1), isActive: false };
    expect(await captureAppError(dashboard.getDashboard(inactive, {}))).toMatchObject({ status: 403 });
  });
});

describe("reports", () => {
  it("builds the records report with totals, table rows and issue notes", async () => {
    const report = await reports.buildReport(asActor(admin), { type: "records" });
    expect(report.type).toBe("records");
    expect(report.truncated).toBe(false);
    expect(report.totals).toMatchObject({
      totalRecords: 4,
      totalReceived: 29,
      totalPass: 20,
      totalRework: 2,
      totalReject: 7,
      submittedRecords: 3,
      completionRate: 75,
    });
    expect(report.table.rows).toHaveLength(4);
    expect(report.table.columns.map((column) => column.key)).toContain("receivingNumber");

    const shoe = report.table.rows.find((row) => row.product === "Shoe");
    expect(shoe).toMatchObject({
      supplier: "Alpha",
      qcBy: "Budi Santoso",
      totalReceived: 10,
      pass: 6,
      rework: 2,
      reject: 2,
      finalDecision: "PARTIAL PASS",
      status: "SUBMITTED",
      issues: 1,
    });
    expect(report.issueNotes).toEqual([
      { receivingNumber: shoe?.receivingNumber ?? "", parameter: "Color", notes: "Uneven dye on two units" },
    ]);

    const filtered = await reports.buildReport(asActor(admin), { type: "records", supplier: "Alpha" });
    expect(filtered.table.rows).toHaveLength(2);
    expect(filtered.totals.totalRecords).toBe(2);
    expect(filtered.filterSummary).toContain("Supplier: Alpha");
  });

  it("builds employee performance, supplier quality and daily reports", async () => {
    const employees = await reports.buildReport(asActor(admin), { type: "employees" });
    expect(employees.table.rows).toHaveLength(2);
    expect(rowBy(employees.table, "employee", "Ayu Lestari")).toMatchObject({
      records: 3,
      submitted: 2,
      totalReceived: 19,
      pass: 14,
      rework: 0,
      reject: 5,
      passRate: 73.7,
      defectRate: 26.3,
    });
    expect(rowBy(employees.table, "employee", "Budi Santoso")).toMatchObject({
      records: 1,
      submitted: 1,
      totalReceived: 10,
      pass: 6,
      rework: 2,
      reject: 2,
      passRate: 60,
      defectRate: 20,
    });

    const suppliers = await reports.buildReport(asActor(admin), { type: "suppliers" });
    expect(suppliers.table.rows).toHaveLength(2);
    expect(rowBy(suppliers.table, "supplier", "Alpha")).toMatchObject({
      records: 2,
      totalReceived: 20,
      pass: 16,
      rework: 2,
      reject: 2,
      passRate: 80,
      rejectRate: 10,
    });
    expect(rowBy(suppliers.table, "supplier", "Beta")).toMatchObject({
      records: 2,
      totalReceived: 9,
      pass: 4,
      rework: 0,
      reject: 5,
      passRate: 44.4,
      rejectRate: 55.6,
    });

    const daily = await reports.buildReport(asActor(admin), { type: "daily" });
    expect(daily.table.rows.map((row) => row.date)).toEqual(["2026-02-01", "2026-02-15", "2026-03-02"]);
    expect(rowBy(daily.table, "date", "2026-02-01")).toMatchObject({
      records: 2,
      submitted: 2,
      totalReceived: 20,
      pass: 16,
      rework: 2,
      reject: 2,
      passRate: 80,
    });
    expect(rowBy(daily.table, "date", "2026-03-02")).toMatchObject({
      records: 1,
      submitted: 0,
      totalReceived: 4,
      pass: 4,
      passRate: 100,
    });
  });

  it("restricts full reports to active administrators", async () => {
    for (const type of ["records", "employees", "suppliers", "daily"]) {
      expect(
        await captureAppError(reports.buildReport(asActor(employee1), { type })),
      ).toMatchObject({ status: 403, code: "FORBIDDEN" });
    }
    const inactiveAdmin = { ...asActor(admin), isActive: false };
    expect(await captureAppError(reports.buildReport(inactiveAdmin, { type: "records" }))).toMatchObject({
      status: 403,
    });
  });

  it("scopes employee exports to records they can see", async () => {
    const adminReport = await reports.buildRecordsReport(asActor(admin), {});
    expect(adminReport.table.rows).toHaveLength(4);

    const employeeReport = await reports.buildRecordsReport(asActor(employee1), {});
    expect(employeeReport.table.rows).toHaveLength(3);
    expect(employeeReport.totals).toMatchObject({
      totalRecords: 3,
      totalReceived: 19,
      totalPass: 14,
      totalReject: 5,
      submittedRecords: 2,
      completionRate: 66.7,
    });
    expect(employeeReport.table.rows.some((row) => row.product === "Shoe")).toBe(false);

    const filtered = await reports.buildRecordsReport(asActor(employee1), { supplier: "Alpha" });
    expect(filtered.table.rows).toHaveLength(1);
    expect(filtered.table.rows[0]?.product).toBe("Bag");

    const otherEmployee = await reports.buildRecordsReport(asActor(employee2), {});
    expect(otherEmployee.table.rows).toHaveLength(1);
    expect(otherEmployee.table.rows[0]?.product).toBe("Shoe");

    const inactiveEmployee = { ...asActor(employee1), isActive: false };
    expect(await captureAppError(reports.buildRecordsReport(inactiveEmployee, {}))).toMatchObject({
      status: 403,
    });
  });

  it("renders valid Excel and PDF files with safe filenames", async () => {
    const report = await reports.buildReport(asActor(admin), { type: "records" });

    const excel = await renderReportExcel(report);
    expect(excel.byteLength).toBeGreaterThan(1000);
    expect(startsWithBytes(excel, [0x50, 0x4b])).toBe(true);

    const pdf = await renderReportPdf(report);
    expect(pdf.byteLength).toBeGreaterThan(1000);
    expect(startsWithBytes(pdf, [0x25, 0x50, 0x44, 0x46])).toBe(true);

    expect(reportFilename(report, "xlsx")).toMatch(/^qcms-records-report-\d{8}-\d{4}\.xlsx$/);
    expect(reportFilename(report, "pdf")).toMatch(/^qcms-records-report-\d{8}-\d{4}\.pdf$/);

    const emptyReport = await reports.buildReport(asActor(admin), { type: "records", supplier: "Nobody" });
    const emptyExcel = await renderReportExcel(emptyReport);
    expect(startsWithBytes(emptyExcel, [0x50, 0x4b])).toBe(true);
    const emptyPdf = await renderReportPdf(emptyReport);
    expect(startsWithBytes(emptyPdf, [0x25, 0x50, 0x44, 0x46])).toBe(true);
  });
});
