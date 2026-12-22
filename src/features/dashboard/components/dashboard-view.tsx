"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { format, subDays } from "date-fns";
import { ArrowRight, FileBarChart, FilePlus2, Filter, MoveHorizontal, RotateCcw } from "lucide-react";
import type { Actor } from "@/types/domain";
import { FINAL_DECISIONS, RECORD_STATUSES } from "@/types/domain";
import { FINAL_DECISION_META, RECORD_STATUS_META } from "@/features/qc/constants";
import type { DashboardData } from "@/features/dashboard/server/dashboard-service";
import { apiGet, getApiErrorMessage, type QueryValue } from "@/lib/api/client";
import { formatDate, formatNumber, todayDateString } from "@/lib/format";
import { useFilterOptions } from "@/hooks/use-filter-options";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/shared/page-header";
import { DecisionBadge, StatusBadge } from "@/components/shared/status-badges";
import { EmptyState } from "@/components/shared/empty-state";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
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
import {
  DailyActivityChart,
  DistributionChart,
  EmployeeActivityChart,
  MonthlyTrendsChart,
} from "./charts";

const ALL = "__all__";

const CARD_LABEL_CLASS = "text-[10px] font-bold uppercase tracking-[0.08em] text-ink-soft";

const RECENT_TABLE_CONTAINER_CLASS =
  "hidden lg:block [scrollbar-color:var(--color-line-strong)_transparent] [scrollbar-width:thin] [&::-webkit-scrollbar]:h-2 [&::-webkit-scrollbar-track]:bg-paper [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-line-strong";

interface FilterState {
  dateFrom: string;
  dateTo: string;
  qcBy: string;
  supplier: string;
  product: string;
  collection: string;
  status: string;
  finalDecision: string;
}

const EMPTY_FILTERS: FilterState = {
  dateFrom: "",
  dateTo: "",
  qcBy: "",
  supplier: "",
  product: "",
  collection: "",
  status: "",
  finalDecision: "",
};

function toQuery(filter: FilterState): Record<string, QueryValue> {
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

function KpiCard({
  label,
  value,
  hint,
  accent,
}: {
  label: string;
  value: string;
  hint?: string;
  accent?: "pass" | "rework" | "reject" | "neutral";
}) {
  const strip =
    accent === "pass"
      ? "bg-pass"
      : accent === "rework"
        ? "bg-rework"
        : accent === "reject"
          ? "bg-reject"
          : "bg-ink";
  return (
    <div className="relative overflow-hidden rounded-card border border-line bg-white p-3.5 shadow-hard-sm">
      <span className={cn("absolute inset-y-0 left-0 w-1", strip)} aria-hidden />
      <p className="text-[10px] font-bold uppercase tracking-[0.11em] text-muted">{label}</p>
      <p className="tabular mt-2 font-serif text-[27px] font-semibold leading-none text-ink">
        {value}
      </p>
      {hint ? <p className="mt-1.5 text-[11px] text-muted">{hint}</p> : null}
    </div>
  );
}

function SelectFilter({
  id,
  label,
  value,
  onChange,
  options,
  placeholder = "All",
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
  placeholder?: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value === "" ? ALL : value} onValueChange={(next) => onChange(next === ALL ? "" : next)}>
        <SelectTrigger id={id} aria-label={label}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{placeholder}</SelectItem>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function DashboardView({ actor }: { actor: Actor }) {
  const isAdmin = actor.role === "ADMIN" || actor.role === "SUPER_ADMIN";
  const [filter, setFilter] = useState<FilterState>(EMPTY_FILTERS);
  const [showFilters, setShowFilters] = useState(true);
  const optionsQuery = useFilterOptions();
  const options = optionsQuery.data;

  const queryParams = useMemo(() => toQuery(filter), [filter]);
  const dashboardQuery = useQuery({
    queryKey: ["dashboard", queryParams],
    queryFn: () => apiGet<DashboardData>("/api/dashboard", queryParams),
    placeholderData: keepPreviousData,
  });

  const data = dashboardQuery.data;
  const kpis = data?.kpis;

  function update<K extends keyof FilterState>(key: K, value: FilterState[K]) {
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

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={isAdmin ? "Operations overview" : "Personal QC overview"}
        title="Dashboard"
        description={
          isAdmin
            ? "Numbers from receiving and QC records. Every card and chart below uses the same filters."
            : "Your QC work and results. This includes only records you created or were assigned to inspect."
        }
        actions={
          <>
            {isAdmin ? (
              <Button asChild variant="outline">
                <Link href="/reports">
                  <FileBarChart />
                  Reports
                </Link>
              </Button>
            ) : null}
            <Button asChild>
              <Link href="/receiving/new">
                <FilePlus2 />
                New QC record
              </Link>
            </Button>
          </>
        }
      />

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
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
        {showFilters ? (
          <div className="border-t border-line bg-paper/50 px-4 py-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5">
                <Label htmlFor="dash-from">Receiving date from</Label>
                <Input
                  id="dash-from"
                  type="date"
                  value={filter.dateFrom}
                  max={filter.dateTo || undefined}
                  onChange={(event) => update("dateFrom", event.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="dash-to">Receiving date to</Label>
                <Input
                  id="dash-to"
                  type="date"
                  value={filter.dateTo}
                  min={filter.dateFrom || undefined}
                  onChange={(event) => update("dateTo", event.target.value)}
                />
              </div>
              {isAdmin ? (
                <>
                  <SelectFilter
                    id="dash-qc"
                    label="QC employee"
                    value={filter.qcBy}
                    onChange={(value) => update("qcBy", value)}
                    placeholder="All employees"
                    options={(options?.employees ?? []).map((employee) => ({
                      value: employee.id,
                      label: employee.name,
                    }))}
                  />
                  <SelectFilter
                    id="dash-supplier"
                    label="Supplier"
                    value={filter.supplier}
                    onChange={(value) => update("supplier", value)}
                    placeholder="All suppliers"
                    options={(options?.suppliers ?? []).map((value) => ({ value, label: value }))}
                  />
                  <SelectFilter
                    id="dash-product"
                    label="Product"
                    value={filter.product}
                    onChange={(value) => update("product", value)}
                    placeholder="All products"
                    options={(options?.products ?? []).map((value) => ({ value, label: value }))}
                  />
                  <SelectFilter
                    id="dash-collection"
                    label="Collection"
                    value={filter.collection}
                    onChange={(value) => update("collection", value)}
                    placeholder="All collections"
                    options={(options?.collections ?? []).map((value) => ({ value, label: value }))}
                  />
                  <SelectFilter
                    id="dash-status"
                    label="Record status"
                    value={filter.status}
                    onChange={(value) => update("status", value)}
                    placeholder="All statuses"
                    options={RECORD_STATUSES.map((status) => ({
                      value: status,
                      label: RECORD_STATUS_META[status].label,
                    }))}
                  />
                  <SelectFilter
                    id="dash-decision"
                    label="Final decision"
                    value={filter.finalDecision}
                    onChange={(value) => update("finalDecision", value)}
                    placeholder="All decisions"
                    options={FINAL_DECISIONS.map((decision) => ({
                      value: decision,
                      label: FINAL_DECISION_META[decision].label,
                    }))}
                  />
                </>
              ) : null}
            </div>
          </div>
        ) : null}
      </Card>

      {dashboardQuery.isError ? (
        <Alert variant="error">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{getApiErrorMessage(dashboardQuery.error)}</span>
            <Button type="button" variant="outline" size="sm" onClick={() => void dashboardQuery.refetch()}>
              Retry
            </Button>
          </div>
        </Alert>
      ) : null}

      {!kpis && dashboardQuery.isPending ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-[104px]" />
          ))}
        </div>
      ) : kpis ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <KpiCard
            label={isAdmin ? "Total receiving records" : "My QC records"}
            value={formatNumber(kpis.totalRecords)}
            hint={`${formatNumber(kpis.submittedRecords)} submitted`}
          />
          <KpiCard
            label="Total received items"
            value={formatNumber(kpis.totalReceived)}
            hint="All filtered records"
          />
          <KpiCard label="Total PASS" value={formatNumber(kpis.totalPass)} accent="pass" />
          <KpiCard label="Total REWORK" value={formatNumber(kpis.totalRework)} accent="rework" />
          <KpiCard label="Total REJECT" value={formatNumber(kpis.totalReject)} accent="reject" />
          <KpiCard
            label="QC completion rate"
            value={`${kpis.completionRate}%`}
            hint={`${formatNumber(kpis.submittedRecords)} of ${formatNumber(kpis.totalRecords)} submitted`}
          />
        </div>
      ) : null}

      {data ? (
        <>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
            <Card className="xl:col-span-2">
              <CardHeader>
                <CardTitle>Daily QC activity</CardTitle>
                <CardDescription>PASS, REWORK, and REJECT quantities per receiving date.</CardDescription>
              </CardHeader>
              <CardContent>
                <DailyActivityChart data={data.dailyActivity} />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>QC quantity distribution</CardTitle>
                <CardDescription>Share of inspected items by result.</CardDescription>
              </CardHeader>
              <CardContent className="flex min-h-[250px] items-center">
                <div className="w-full">
                  <DistributionChart distribution={data.distribution} />
                </div>
              </CardContent>
            </Card>
          </div>

          {isAdmin ? (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Monthly QC trends</CardTitle>
                  <CardDescription>Inspection quantities grouped by month.</CardDescription>
                </CardHeader>
                <CardContent>
                  <MonthlyTrendsChart data={data.monthlyTrends} />
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>QC activity by employee</CardTitle>
                  <CardDescription>Records assigned to each QC operator (top 8).</CardDescription>
                </CardHeader>
                <CardContent>
                  <EmployeeActivityChart data={data.employeeActivity} />
                </CardContent>
              </Card>
            </div>
          ) : null}

          <Card className="overflow-hidden">
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle>Recent QC activity</CardTitle>
                <CardDescription>The latest records that match the current filters.</CardDescription>
              </div>
              <Button asChild variant="ghost" size="sm">
                <Link href="/receiving">
                  View all
                  <ArrowRight />
                </Link>
              </Button>
            </CardHeader>
            {data.recentRecords.length === 0 ? (
              <CardContent>
                <EmptyState
                  title="No records match these filters"
                  description="Adjust the filters or create a new QC receiving record."
                  action={
                    <Button asChild size="sm">
                      <Link href="/receiving/new">
                        <FilePlus2 />
                        New QC record
                      </Link>
                    </Button>
                  }
                />
              </CardContent>
            ) : (
              <>
                <CardContent className="lg:hidden">
                  <ul className="grid gap-3 sm:grid-cols-2">
                    {data.recentRecords.map((record) => (
                      <li key={record.id} className="rounded-card border border-line bg-paper/40 p-3.5">
                        <div className="flex items-start justify-between gap-2">
                          <Link
                            href={`/receiving/${record.id}`}
                            className="font-mono text-[12px] font-semibold text-accent underline-offset-2 hover:underline"
                          >
                            {record.receivingNumber}
                          </Link>
                          <StatusBadge status={record.status} />
                        </div>
                        <p className="mt-2 text-sm font-medium text-ink">{record.supplier}</p>
                        <p className="text-xs text-muted">{record.product}</p>
                        <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2.5 border-t border-line pt-3">
                          <div>
                            <dt className={CARD_LABEL_CLASS}>Date</dt>
                            <dd className="mt-0.5 text-xs text-ink">{formatDate(record.receivingDate)}</dd>
                          </div>
                          {isAdmin ? (
                            <div>
                              <dt className={CARD_LABEL_CLASS}>QC By</dt>
                              <dd className="mt-0.5 text-xs text-ink">{record.qcBy.name}</dd>
                            </div>
                          ) : null}
                          <div>
                            <dt className={CARD_LABEL_CLASS}>Total</dt>
                            <dd className="tabular mt-0.5 text-xs font-medium text-ink">
                              {formatNumber(record.totalReceived)}
                            </dd>
                          </div>
                          <div>
                            <dt className={CARD_LABEL_CLASS}>Result</dt>
                            <dd className="tabular mt-0.5 whitespace-nowrap text-xs">
                              <span className="text-pass">{record.passQuantity}</span> /{" "}
                              <span className="text-rework">{record.reworkQuantity}</span> /{" "}
                              <span className="text-reject">{record.rejectQuantity}</span>
                            </dd>
                          </div>
                        </dl>
                        <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3">
                          <span className={CARD_LABEL_CLASS}>Decision</span>
                          <DecisionBadge decision={record.finalDecision} />
                        </div>
                      </li>
                    ))}
                  </ul>
                </CardContent>
                <div className="hidden items-center gap-1.5 border-y border-line bg-paper/60 px-5 py-2 text-[11px] font-medium text-muted lg:flex xl:hidden">
                  <MoveHorizontal className="size-3.5 shrink-0" aria-hidden />
                  Scroll sideways to see all columns
                </div>
                <Table containerClassName={RECENT_TABLE_CONTAINER_CLASS}>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Receiving No.</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Supplier / Product</TableHead>
                      {isAdmin ? <TableHead>QC By</TableHead> : null}
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead className="text-right">Result</TableHead>
                      <TableHead>Decision</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.recentRecords.map((record) => (
                      <TableRow key={record.id}>
                        <TableCell>
                          <Link
                            href={`/receiving/${record.id}`}
                            className="font-mono text-[12px] font-semibold text-accent underline-offset-2 hover:underline"
                          >
                            {record.receivingNumber}
                          </Link>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">{formatDate(record.receivingDate)}</TableCell>
                        <TableCell>
                          <span className="block font-medium text-ink">{record.supplier}</span>
                          <span className="block text-xs text-muted">{record.product}</span>
                        </TableCell>
                        {isAdmin ? <TableCell className="whitespace-nowrap">{record.qcBy.name}</TableCell> : null}
                        <TableCell className="tabular text-right">{formatNumber(record.totalReceived)}</TableCell>
                        <TableCell className="tabular whitespace-nowrap text-right text-xs">
                          <span className="text-pass">{record.passQuantity}</span> /{" "}
                          <span className="text-rework">{record.reworkQuantity}</span> /{" "}
                          <span className="text-reject">{record.rejectQuantity}</span>
                        </TableCell>
                        <TableCell>
                          <DecisionBadge decision={record.finalDecision} />
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={record.status} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </>
            )}
          </Card>
        </>
      ) : null}
    </div>
  );
}
