"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { format, subDays } from "date-fns";
import {
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  Printer,
  RotateCcw,
} from "lucide-react";
import { FINAL_DECISIONS, RECORD_STATUSES } from "@/types/domain";
import { FINAL_DECISION_META, RECORD_STATUS_META } from "@/features/qc/constants";
import type { ReportResult } from "@/features/reports/server/report-service";
import type { ReportType } from "@/schemas/qc";
import { apiGet, buildQuery, getApiErrorMessage, type QueryValue } from "@/lib/api/client";
import { formatDateTime, formatNumber, todayDateString } from "@/lib/format";
import { useFilterOptions } from "@/hooks/use-filter-options";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

const ALL = "__all__";

const REPORT_TABS: Array<{ value: ReportType; label: string; hint: string }> = [
  { value: "records", label: "QC records", hint: "Every matching receiving / QC record with its decision, status, and issue count." },
  { value: "employees", label: "Employee performance", hint: "Records, inspected items, results, and rates per QC employee." },
  { value: "suppliers", label: "Supplier quality", hint: "Received quantities and quality rates per supplier." },
  { value: "daily", label: "Daily QC", hint: "Date-based totals and pass rate for each receiving date." },
];

interface ReportFilters {
  dateFrom: string;
  dateTo: string;
  qcBy: string;
  supplier: string;
  product: string;
  collection: string;
  status: string;
  finalDecision: string;
}

const EMPTY_FILTERS: ReportFilters = {
  dateFrom: "",
  dateTo: "",
  qcBy: "",
  supplier: "",
  product: "",
  collection: "",
  status: "",
  finalDecision: "",
};

function filterParams(filter: ReportFilters): Record<string, QueryValue> {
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

function exportHref(type: ReportType, filter: ReportFilters, format: "xlsx" | "pdf"): string {
  const params: Record<string, QueryValue> = { ...filterParams(filter), type, format };
  return `/api/reports/export${buildQuery(params)}`;
}

function printHref(type: ReportType, filter: ReportFilters): string {
  return `/reports/print${buildQuery({ ...filterParams(filter), type })}`;
}

function formatCell(value: string | number, key: string): string {
  if (typeof value === "number") {
    if (key === "passRate" || key === "defectRate" || key === "rejectRate") return `${value}%`;
    return formatNumber(value);
  }
  return value;
}

export function ReportsView() {
  const [type, setType] = useState<ReportType>("records");
  const [filter, setFilter] = useState<ReportFilters>(EMPTY_FILTERS);
  const [showFilters, setShowFilters] = useState(true);

  const optionsQuery = useFilterOptions();
  const options = optionsQuery.data;

  const queryParams = useMemo<Record<string, QueryValue>>(
    () => ({ type, ...filterParams(filter) }),
    [type, filter],
  );

  const reportQuery = useQuery({
    queryKey: ["reports", queryParams],
    queryFn: () => apiGet<ReportResult>("/api/reports", queryParams),
    placeholderData: keepPreviousData,
  });
  const report = reportQuery.data;

  function update<K extends keyof ReportFilters>(key: K, value: ReportFilters[K]) {
    setFilter((current) => ({ ...current, [key]: value }));
  }

  function applyPreset(days: number | null) {
    if (days === null) {
      setFilter((current) => ({ ...current, dateFrom: "", dateTo: "" }));
      return;
    }
    const today = new Date();
    setFilter((current) => ({
      ...current,
      dateFrom: format(subDays(today, days - 1), "yyyy-MM-dd"),
      dateTo: todayDateString(),
    }));
  }

  const hasActiveFilters = Object.values(filter).some((value) => value !== "");
  const activeTab = REPORT_TABS.find((tab) => tab.value === type) ?? REPORT_TABS[0];

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Reporting & export"
        title="QC reports"
        description="Build a report from live records, then export it to Excel or PDF, or print it. Reports show only the records your account can see."
        actions={
          <>
            <Button asChild variant="outline">
              <a href={exportHref(type, filter, "xlsx")}>
                <FileSpreadsheet />
                Excel
              </a>
            </Button>
            <Button asChild variant="outline">
              <a href={exportHref(type, filter, "pdf")}>
                <FileText />
                PDF
              </a>
            </Button>
            <Button asChild>
              <a href={printHref(type, filter)} target="_blank" rel="noreferrer">
                <Printer />
                Printable report
              </a>
            </Button>
          </>
        }
      />

      <div className="flex flex-col gap-2">
        <Tabs value={type} onValueChange={(value) => setType(value as ReportType)}>
          <TabsList>
            {REPORT_TABS.map((tab) => (
              <TabsTrigger key={tab.value} value={tab.value}>
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <p className="text-xs leading-relaxed text-muted">{activeTab?.hint}</p>
      </div>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-3">
          <button
            type="button"
            onClick={() => setShowFilters((value) => !value)}
            className="inline-flex items-center gap-2 text-[12px] font-bold uppercase tracking-[0.09em] text-ink-soft hover:text-ink"
            aria-expanded={showFilters}
          >
            <Filter className="size-3.5" />
            Filters
            {hasActiveFilters ? (
              <span className="rounded-[3px] bg-accent-soft px-1.5 py-0.5 text-[10px] text-accent-strong">
                active
              </span>
            ) : null}
          </button>
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { label: "7 days", days: 7 },
              { label: "30 days", days: 30 },
              { label: "90 days", days: 90 },
              { label: "All time", days: null },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => applyPreset(preset.days)}
                className="rounded-[3px] border border-line bg-white px-2 py-1 text-[11px] font-semibold text-ink-soft transition-colors hover:border-ink hover:text-ink"
              >
                {preset.label}
              </button>
            ))}
            {hasActiveFilters ? (
              <Button type="button" variant="ghost" size="sm" onClick={() => setFilter(EMPTY_FILTERS)}>
                <RotateCcw />
                Reset
              </Button>
            ) : null}
          </div>
        </div>
        <div className={cn("border-t border-line bg-paper/50 px-3.5 py-3.5", showFilters ? "block" : "hidden")}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="rpt-from">Receiving date from</Label>
              <Input
                id="rpt-from"
                type="date"
                value={filter.dateFrom}
                max={filter.dateTo || undefined}
                onChange={(event) => update("dateFrom", event.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rpt-to">Receiving date to</Label>
              <Input
                id="rpt-to"
                type="date"
                value={filter.dateTo}
                min={filter.dateFrom || undefined}
                onChange={(event) => update("dateTo", event.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rpt-qc">QC employee</Label>
              <Select
                value={filter.qcBy === "" ? ALL : filter.qcBy}
                onValueChange={(value) => update("qcBy", value === ALL ? "" : value)}
              >
                <SelectTrigger id="rpt-qc">
                  <SelectValue placeholder="All employees" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All employees</SelectItem>
                  {(options?.employees ?? []).map((employee) => (
                    <SelectItem key={employee.id} value={employee.id}>
                      {employee.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rpt-supplier">Supplier</Label>
              <Select
                value={filter.supplier === "" ? ALL : filter.supplier}
                onValueChange={(value) => update("supplier", value === ALL ? "" : value)}
              >
                <SelectTrigger id="rpt-supplier">
                  <SelectValue placeholder="All suppliers" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All suppliers</SelectItem>
                  {(options?.suppliers ?? []).map((supplier) => (
                    <SelectItem key={supplier} value={supplier}>
                      {supplier}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rpt-product">Product</Label>
              <Select
                value={filter.product === "" ? ALL : filter.product}
                onValueChange={(value) => update("product", value === ALL ? "" : value)}
              >
                <SelectTrigger id="rpt-product">
                  <SelectValue placeholder="All products" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All products</SelectItem>
                  {(options?.products ?? []).map((product) => (
                    <SelectItem key={product} value={product}>
                      {product}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rpt-collection">Collection</Label>
              <Select
                value={filter.collection === "" ? ALL : filter.collection}
                onValueChange={(value) => update("collection", value === ALL ? "" : value)}
              >
                <SelectTrigger id="rpt-collection">
                  <SelectValue placeholder="All collections" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All collections</SelectItem>
                  {(options?.collections ?? []).map((collection) => (
                    <SelectItem key={collection} value={collection}>
                      {collection}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rpt-status">Record status</Label>
              <Select
                value={filter.status === "" ? ALL : filter.status}
                onValueChange={(value) => update("status", value === ALL ? "" : value)}
              >
                <SelectTrigger id="rpt-status">
                  <SelectValue placeholder="All statuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All statuses</SelectItem>
                  {RECORD_STATUSES.map((status) => (
                    <SelectItem key={status} value={status}>
                      {RECORD_STATUS_META[status].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rpt-decision">Final decision</Label>
              <Select
                value={filter.finalDecision === "" ? ALL : filter.finalDecision}
                onValueChange={(value) => update("finalDecision", value === ALL ? "" : value)}
              >
                <SelectTrigger id="rpt-decision">
                  <SelectValue placeholder="All decisions" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All decisions</SelectItem>
                  {FINAL_DECISIONS.map((decision) => (
                    <SelectItem key={decision} value={decision}>
                      {FINAL_DECISION_META[decision].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
      </Card>

      {reportQuery.isError ? (
        <Alert variant="error">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{getApiErrorMessage(reportQuery.error)}</span>
            <Button type="button" variant="outline" size="sm" onClick={() => void reportQuery.refetch()}>
              Retry
            </Button>
          </div>
        </Alert>
      ) : null}

      {!report && reportQuery.isPending ? (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
            {Array.from({ length: 7 }).map((_, index) => (
              <Skeleton key={index} className="h-[78px]" />
            ))}
          </div>
          <Skeleton className="h-64 w-full" />
        </div>
      ) : report ? (
        <>
          <div className={cn("transition-opacity", reportQuery.isFetching && "opacity-60")}>
            <Card>
              <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
                <div>
                  <CardTitle>{report.title}</CardTitle>
                  <CardDescription>
                    Generated {formatDateTime(report.generatedAt)} by {report.generatedBy}
                  </CardDescription>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {report.filterSummary.length > 0 ? (
                      report.filterSummary.map((line) => (
                        <span
                          key={line}
                          className="rounded-[3px] border border-line bg-paper px-2 py-1 text-[11px] font-medium text-ink-soft"
                        >
                          {line}
                        </span>
                      ))
                    ) : (
                      <span className="rounded-[3px] border border-line bg-paper px-2 py-1 text-[11px] font-medium text-ink-soft">
                        No filters — all records
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button asChild variant="outline" size="sm">
                    <a href={exportHref(type, filter, "xlsx")}>
                      <Download />
                      Excel
                    </a>
                  </Button>
                  <Button asChild variant="outline" size="sm">
                    <a href={exportHref(type, filter, "pdf")}>
                      <Download />
                      PDF
                    </a>
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
                  {[
                    { label: "Records", value: formatNumber(report.totals.totalRecords) },
                    { label: "Submitted", value: formatNumber(report.totals.submittedRecords) },
                    { label: "Completion", value: `${report.totals.completionRate}%` },
                    { label: "Total received", value: formatNumber(report.totals.totalReceived) },
                    { label: "PASS", value: formatNumber(report.totals.totalPass) },
                    { label: "REWORK", value: formatNumber(report.totals.totalRework) },
                    { label: "REJECT", value: formatNumber(report.totals.totalReject) },
                  ].map((item) => (
                    <div key={item.label} className="rounded-[5px] border border-line bg-paper/60 px-3 py-2.5">
                      <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-muted">{item.label}</p>
                      <p className="tabular mt-1 font-serif text-xl font-semibold leading-none text-ink">
                        {item.value}
                      </p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>

          {report.truncated ? (
            <Alert variant="warning">
              <span>
                This report has more than 5000 matching records and was truncated. Narrow the filters to
                include every record.
              </span>
            </Alert>
          ) : null}

          <Card className="overflow-hidden">
            {report.table.rows.length === 0 ? (
              <EmptyState
                title="No data for this report"
                description="No records match the selected filters. Widen the date range or reset the filters."
                action={
                  hasActiveFilters ? (
                    <Button type="button" variant="outline" size="sm" onClick={() => setFilter(EMPTY_FILTERS)}>
                      Reset filters
                    </Button>
                  ) : null
                }
              />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    {report.table.columns.map((column) => (
                      <TableHead
                        key={column.key}
                        className={cn(column.align === "right" && "text-right")}
                      >
                        {column.label}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {report.table.rows.map((row, rowIndex) => (
                    <TableRow key={rowIndex}>
                      {report.table.columns.map((column) => (
                        <TableCell
                          key={column.key}
                          className={cn(
                            column.align === "right" && "tabular text-right",
                            column.key === "receivingNumber" && "font-mono text-[12px] font-semibold",
                          )}
                        >
                          {formatCell(row[column.key] ?? "", column.key)}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>

          {report.issueNotes.length > 0 ? (
            <Card className="overflow-hidden">
              <CardHeader>
                <CardTitle>Inspection issue notes</CardTitle>
                <CardDescription>Notes recorded for ISSUE findings on the matching records.</CardDescription>
              </CardHeader>
              <div className="max-h-[420px] overflow-y-auto border-t border-line">
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>Receiving No.</TableHead>
                      <TableHead>Parameter</TableHead>
                      <TableHead>Note</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {report.issueNotes.map((issue, index) => (
                      <TableRow key={`${issue.receivingNumber}-${issue.parameter}-${index}`}>
                        <TableCell className="whitespace-nowrap font-mono text-[12px] font-semibold">
                          {issue.receivingNumber}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">{issue.parameter}</TableCell>
                        <TableCell className="text-ink-soft">{issue.notes || "—"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </Card>
          ) : null}
        </>
      ) : null}

      <p className="text-xs text-muted">
        Need a single record? Open any record from{" "}
        <Link href="/receiving" className="font-semibold text-accent underline-offset-2 hover:underline">
          Receiving / QC Records
        </Link>{" "}
        and use its Print action.
      </p>
    </div>
  );
}
