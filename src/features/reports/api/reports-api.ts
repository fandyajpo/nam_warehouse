import { apiGet, buildQuery, type QueryValue } from "@/lib/api/client";
import type { ReportResult } from "@/features/reports/server/report-service";
import type { ReportType } from "@/schemas/qc";

export interface ReportFilters {
  dateFrom: string;
  dateTo: string;
  qcBy: string;
  supplier: string;
  product: string;
  collection: string;
  status: string;
  finalDecision: string;
}

export function reportFilterParams(filter: ReportFilters): Record<string, QueryValue> {
  return {
    dateFrom: filter.dateFrom || undefined,
    dateTo: filter.dateTo || undefined,
    qcBy: filter.qcBy || undefined,
    supplier: filter.supplier || undefined,
    product: filter.product || undefined,
    collection: filter.collection || undefined,
    status: filter.status || undefined,
    finalDecision: filter.finalDecision || undefined,
  };
}

export function fetchReport(params: Record<string, QueryValue>): Promise<ReportResult> {
  return apiGet<ReportResult>("/api/reports", params);
}

export function reportExportHref(
  type: ReportType,
  filter: ReportFilters,
  format: "xlsx" | "pdf",
): string {
  return `/api/reports/export${buildQuery({ ...reportFilterParams(filter), type, format })}`;
}

export function reportPrintHref(type: ReportType, filter: ReportFilters): string {
  return `/reports/print${buildQuery({ ...reportFilterParams(filter), type })}`;
}
