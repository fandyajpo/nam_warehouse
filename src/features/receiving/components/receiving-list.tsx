"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Download,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  Filter,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  createColumnHelper,
  rowPaginationFeature,
  rowSortingFeature,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import type { Actor } from "@/types/domain";
import {
  FINAL_DECISIONS,
  QC_FILTER_MINE,
  QC_FILTER_UNASSIGNED,
  RECORD_STATUSES,
} from "@/types/domain";
import { FINAL_DECISION_META, RECORD_STATUS_META } from "@/features/qc/constants";
import type { ReceivingRecordListItem } from "@/features/qc/server/qc-service";
import type { RecordSortField } from "@/schemas/qc";
import { useReceivingRecords } from "@/features/receiving/hooks/use-receiving-records";
import { useDeleteRecords } from "@/features/receiving/hooks/use-delete-records";
import { DeleteRecordsDialog } from "./delete-records-dialog";
import { ImportRecordsDialog } from "./import-records-dialog";
import { buildQuery, getApiErrorMessage, type QueryValue } from "@/lib/api/client";
import { formatDate, formatNumber } from "@/lib/format";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useTableSelection } from "@/hooks/use-table-selection";
import { useFilterOptions } from "@/features/qc/hooks/use-filter-options";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/shared/page-header";
import { DecisionBadge, StatusBadge } from "@/components/shared/status-badges";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { PaginationBar } from "@/components/shared/pagination-bar";
import { BulkActionBar } from "@/components/shared/bulk-action-bar";
import { SelectCheckbox } from "@/components/shared/select-checkbox";
import { TableSkeleton } from "@/components/shared/table-skeleton";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DateInput } from "@/components/ui/date-input";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const ALL = "__all__";

const features = tableFeatures({ rowPaginationFeature, rowSortingFeature });
const columnHelper = createColumnHelper<typeof features, ReceivingRecordListItem>();

const SORTABLE_COLUMNS = new Set<string>([
  "receivingNumber",
  "receivingDate",
  "supplier",
  "product",
  "totalReceived",
  "status",
  "finalDecision",
]);

const RIGHT_ALIGNED = new Set<string>([
  "totalReceived",
  "passQuantity",
  "reworkQuantity",
  "rejectQuantity",
]);

/** Lower-priority columns hide on small screens so the table fits phones. */
const COLUMN_VISIBILITY: Record<string, string> = {
  receivingDate: "hidden sm:table-cell",
  product: "hidden md:table-cell",
  totalReceived: "hidden sm:table-cell",
  passQuantity: "hidden lg:table-cell",
  reworkQuantity: "hidden lg:table-cell",
  rejectQuantity: "hidden lg:table-cell",
  qcBy: "hidden xl:table-cell",
  status: "hidden md:table-cell",
};

const columns = columnHelper.columns([
  columnHelper.accessor("receivingNumber", {
    header: "Receiving No.",
    cell: (info) => (
      <Link
        href={`/receiving/${info.row.original.id}`}
        className="font-mono text-[12px] font-semibold text-accent underline-offset-2 hover:underline"
      >
        {info.getValue()}
      </Link>
    ),
  }),
  columnHelper.accessor("receivingDate", {
    header: "Date",
    cell: (info) => <span className="whitespace-nowrap">{formatDate(info.getValue())}</span>,
  }),
  columnHelper.accessor("supplier", {
    header: "Supplier",
    cell: (info) => <span className="font-medium">{info.getValue()}</span>,
  }),
  columnHelper.accessor("product", {
    header: "Product",
    cell: (info) => (
      <span>
        <span className="block">{info.getValue()}</span>
        {info.row.original.collection ? (
          <span className="block text-xs text-muted">{info.row.original.collection}</span>
        ) : null}
      </span>
    ),
  }),
  columnHelper.accessor("totalReceived", {
    header: "Received",
    cell: (info) => <span className="tabular block text-right font-semibold">{formatNumber(info.getValue())}</span>,
  }),
  columnHelper.accessor("passQuantity", {
    header: "PASS",
    cell: (info) => <span className="tabular block text-right text-pass">{formatNumber(info.getValue())}</span>,
  }),
  columnHelper.accessor("reworkQuantity", {
    header: "REWORK",
    cell: (info) => <span className="tabular block text-right text-rework">{formatNumber(info.getValue())}</span>,
  }),
  columnHelper.accessor("rejectQuantity", {
    header: "REJECT",
    cell: (info) => <span className="tabular block text-right text-reject">{formatNumber(info.getValue())}</span>,
  }),
  columnHelper.accessor((row) => row.qcBy?.name ?? "—", {
    id: "qcBy",
    header: "QC By",
    cell: (info) => <span className="whitespace-nowrap">{info.getValue()}</span>,
  }),
  columnHelper.accessor("finalDecision", {
    header: "Decision",
    cell: (info) => <DecisionBadge decision={info.getValue()} />,
  }),
  columnHelper.accessor("status", {
    header: "Status",
    cell: (info) => <StatusBadge status={info.getValue()} />,
  }),
  columnHelper.accessor((row) => row.id, {
    id: "actions",
    header: "",
    cell: (info) => (
      <Link
        href={`/receiving/${info.getValue()}`}
        className="text-[12px] font-semibold text-ink underline-offset-2 hover:text-accent hover:underline"
      >
        View
      </Link>
    ),
  }),
]);

const EMPTY_ROWS: ReceivingRecordListItem[] = [];

interface ListFilters {
  dateFrom: string;
  dateTo: string;
  qcBy: string;
  supplier: string;
  product: string;
  collection: string;
  status: string;
  finalDecision: string;
}

const EMPTY_FILTERS: ListFilters = {
  dateFrom: "",
  dateTo: "",
  qcBy: "",
  supplier: "",
  product: "",
  collection: "",
  status: "",
  finalDecision: "",
};

export function ReceivingList({ actor }: { actor: Actor }) {
  const isAdmin = actor.role === "ADMIN" || actor.role === "SUPER_ADMIN";
  const [searchInput, setSearchInput] = useState("");
  const debouncedSearch = useDebouncedValue(searchInput.trim(), 350);
  const [filters, setFilters] = useState<ListFilters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [sortBy, setSortBy] = useState<RecordSortField>("receivingDate");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [showFilters, setShowFilters] = useState(true);
  const { selectedIds, clearSelection, toggleRow, togglePage } = useTableSelection();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const deleteRecords = useDeleteRecords();

  const optionsQuery = useFilterOptions();
  const options = optionsQuery.data;

  const queryParams = useMemo<Record<string, QueryValue>>(
    () => ({
      page,
      pageSize,
      search: debouncedSearch || undefined,
      dateFrom: filters.dateFrom || undefined,
      dateTo: filters.dateTo || undefined,
      qcBy: filters.qcBy || undefined,
      supplier: filters.supplier || undefined,
      product: filters.product || undefined,
      collection: filters.collection || undefined,
      status: filters.status || undefined,
      finalDecision: filters.finalDecision || undefined,
      sortBy,
      sortOrder,
    }),
    [page, pageSize, debouncedSearch, filters, sortBy, sortOrder],
  );

  const recordsQuery = useReceivingRecords(queryParams);

  const data = recordsQuery.data;

  const table = useTable({
    features,
    columns,
    data: data?.items ?? EMPTY_ROWS,
    manualPagination: true,
    manualSorting: true,
    rowCount: data?.total ?? 0,
  });

  function changePage(next: number) {
    clearSelection();
    setPage(next);
  }

  function updateFilter<K extends keyof ListFilters>(key: K, value: ListFilters[K]) {
    clearSelection();
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  }

  function resetFilters() {
    clearSelection();
    setFilters(EMPTY_FILTERS);
    setSearchInput("");
    setPage(1);
  }

  function toggleSort(columnId: string) {
    if (!SORTABLE_COLUMNS.has(columnId)) return;
    const field = columnId as RecordSortField;
    if (sortBy === field) {
      setSortOrder((current) => (current === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(field);
      setSortOrder(field === "receivingDate" || field === "totalReceived" ? "desc" : "asc");
    }
    clearSelection();
    setPage(1);
  }

  const hasActiveFilters =
    searchInput.trim().length > 0 || Object.values(filters).some((value) => value !== "");

  const exportParams = useMemo<Record<string, string>>(() => {
    const base: Record<string, string> = { type: "records" };
    for (const [key, value] of Object.entries(filters)) {
      if (value) base[key] = value;
    }
    return base;
  }, [filters]);

  // With no selection, exports use the current filters. With a selection,
  // exports contain only the selected records.
  const xlsxHref = `/api/reports/export${buildQuery({ ...exportParams, format: "xlsx" })}`;
  const pdfHref = `/api/reports/export${buildQuery({ ...exportParams, format: "pdf" })}`;
  const rows = table.getRowModel().rows;
  const pageIds = rows.map((row) => row.original.id);
  const selectedCount = selectedIds.size;
  const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.has(id));
  const somePageSelected = pageIds.some((id) => selectedIds.has(id));
  const selectedQuery = [...selectedIds].join(",");
  const selectedXlsxHref = `/api/reports/export${buildQuery({ type: "records", ids: selectedQuery, format: "xlsx" })}`;
  const selectedPdfHref = `/api/reports/export${buildQuery({ type: "records", ids: selectedQuery, format: "pdf" })}`;

  async function confirmDelete() {
    try {
      const result = await deleteRecords.mutateAsync([...selectedIds]);
      toast.success(`${result.deleted} record${result.deleted === 1 ? "" : "s"} deleted.`);
      clearSelection();
      setDeleteOpen(false);
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="QC records"
        title="Receiving / QC records"
        description={
          isAdmin
            ? "All receiving and inspection records. Search, filter, sort, open, and export."
            : "Records you created or were assigned to inspect."
        }
        actions={
          <>
            <Button asChild variant="outline">
              <a href={xlsxHref}>
                <Download />
                Excel
              </a>
            </Button>
            <Button asChild variant="outline">
              <a href={pdfHref}>
                <Download />
                PDF
              </a>
            </Button>
            {isAdmin ? (
              <Button type="button" variant="outline" onClick={() => setImportOpen(true)}>
                <Upload />
                Import CSV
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
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-3">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <div className="relative w-full max-w-xs">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted" />
              <Input
                value={searchInput}
                onChange={(event) => {
                  clearSelection();
                  setSearchInput(event.target.value);
                  setPage(1);
                }}
                placeholder="Search by receiving number…"
                className="pl-8"
                aria-label="Search by receiving number"
              />
              {searchInput ? (
                <button
                  type="button"
                  onClick={() => {
                    clearSelection();
                    setSearchInput("");
                    setPage(1);
                  }}
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded-[3px] p-0.5 text-muted hover:text-ink"
                  aria-label="Clear search"
                >
                  <X className="size-3.5" />
                </button>
              ) : null}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowFilters((value) => !value)}
              aria-expanded={showFilters}
              className="lg:hidden"
            >
              <Filter />
              Filters
            </Button>
            <div className="flex items-center gap-1.5">
              {[
                { label: "My records", value: QC_FILTER_MINE },
                { label: "Unassigned", value: QC_FILTER_UNASSIGNED },
              ].map((preset) => {
                const active = filters.qcBy === preset.value;
                return (
                  <button
                    key={preset.value}
                    type="button"
                    onClick={() => updateFilter("qcBy", active ? "" : preset.value)}
                    aria-pressed={active}
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-[11px] font-semibold shadow-hard-sm transition-[border-color,color,transform] duration-150 active:scale-[0.96]",
                      active
                        ? "border-accent bg-accent text-white"
                        : "border-line bg-white text-ink-soft hover:border-ink hover:text-ink",
                    )}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="hidden items-center gap-2 lg:flex">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowFilters((value) => !value)}
              aria-expanded={showFilters}
            >
              <Filter />
              Filters
              {hasActiveFilters ? (
                <span className="rounded-[3px] bg-accent-soft px-1.5 py-0.5 text-[10px] text-accent-strong">
                  active
                </span>
              ) : null}
            </Button>
            {hasActiveFilters ? (
              <Button type="button" variant="ghost" size="sm" onClick={resetFilters}>
                <RotateCcw />
                Reset
              </Button>
            ) : null}
          </div>
        </div>

        <div className={cn("border-t border-line bg-paper/50 px-3.5 py-3.5", showFilters ? "block" : "hidden")}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="flt-from">Date from</Label>
              <DateInput
                id="flt-from"
                value={filters.dateFrom}
                max={filters.dateTo || undefined}
                onChange={(value) => updateFilter("dateFrom", value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="flt-to">Date to</Label>
              <DateInput
                id="flt-to"
                value={filters.dateTo}
                min={filters.dateFrom || undefined}
                onChange={(value) => updateFilter("dateTo", value)}
              />
            </div>
            {isAdmin ? (
              <div className="space-y-1.5">
                <Label htmlFor="flt-qc">QC employee</Label>
                <Select
                  value={filters.qcBy === "" ? ALL : filters.qcBy}
                  onValueChange={(value) => updateFilter("qcBy", value === ALL ? "" : value)}
                >
                  <SelectTrigger id="flt-qc">
                    <SelectValue placeholder="All employees" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL}>All employees</SelectItem>
                    <SelectItem value={QC_FILTER_MINE}>My records</SelectItem>
                    <SelectItem value={QC_FILTER_UNASSIGNED}>Unassigned</SelectItem>
                    {(options?.employees ?? []).map((employee) => (
                      <SelectItem key={employee.id} value={employee.id}>
                        {employee.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="flt-supplier">Supplier</Label>
              <Select
                value={filters.supplier === "" ? ALL : filters.supplier}
                onValueChange={(value) => updateFilter("supplier", value === ALL ? "" : value)}
              >
                <SelectTrigger id="flt-supplier">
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
              <Label htmlFor="flt-product">Product</Label>
              <Select
                value={filters.product === "" ? ALL : filters.product}
                onValueChange={(value) => updateFilter("product", value === ALL ? "" : value)}
              >
                <SelectTrigger id="flt-product">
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
              <Label htmlFor="flt-collection">Collection</Label>
              <Select
                value={filters.collection === "" ? ALL : filters.collection}
                onValueChange={(value) => updateFilter("collection", value === ALL ? "" : value)}
              >
                <SelectTrigger id="flt-collection">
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
              <Label htmlFor="flt-status">Status</Label>
              <Select
                value={filters.status === "" ? ALL : filters.status}
                onValueChange={(value) => updateFilter("status", value === ALL ? "" : value)}
              >
                <SelectTrigger id="flt-status">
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
              <Label htmlFor="flt-decision">Final decision</Label>
              <Select
                value={filters.finalDecision === "" ? ALL : filters.finalDecision}
                onValueChange={(value) => updateFilter("finalDecision", value === ALL ? "" : value)}
              >
                <SelectTrigger id="flt-decision">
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

      {recordsQuery.isError ? (
        <ErrorState
          title="Could not load QC records"
          message={getApiErrorMessage(recordsQuery.error)}
          onRetry={() => void recordsQuery.refetch()}
          retrying={recordsQuery.isFetching}
        />
      ) : null}

      <Card className="overflow-hidden">
        {recordsQuery.isPending && !data ? (
          <TableSkeleton rows={6} columns={8} />
        ) : rows.length === 0 ? (
          <EmptyState
            title="No QC records found"
            description={
              hasActiveFilters
                ? "No records match the current search and filters. Reset them to see more."
                : "Create the first receiving and QC inspection record."
            }
            action={
              hasActiveFilters ? (
                <Button type="button" variant="outline" size="sm" onClick={resetFilters}>
                  Reset filters
                </Button>
              ) : (
                <Button asChild size="sm">
                  <Link href="/receiving/new">
                    <FilePlus2 />
                    New QC record
                  </Link>
                </Button>
              )
            }
          />
        ) : (
          <div className={cn("transition-opacity", recordsQuery.isFetching && "opacity-60")}>
            <BulkActionBar selectedCount={selectedCount} onClear={clearSelection}>
              <Button asChild variant="outline" size="sm">
                <a href={selectedXlsxHref}>
                  <FileSpreadsheet />
                  Excel
                </a>
              </Button>
              <Button asChild variant="outline" size="sm">
                <a href={selectedPdfHref}>
                  <FileText />
                  PDF
                </a>
              </Button>
              {isAdmin ? (
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => setDeleteOpen(true)}
                >
                  <Trash2 />
                  Delete
                </Button>
              ) : null}
            </BulkActionBar>
            <Table>
              <TableHeader>
                {table.getHeaderGroups().map((headerGroup) => (
                  <TableRow key={headerGroup.id} className="hover:bg-transparent">
                    <TableHead className="w-10 pr-0">
                      <SelectCheckbox
                        checked={allPageSelected}
                        indeterminate={!allPageSelected && somePageSelected}
                        onChange={(checked) => togglePage(pageIds, checked)}
                        label="Select all records on this page"
                      />
                    </TableHead>
                    {headerGroup.headers.map((header) => {
                      const id = header.column.id;
                      const label =
                        typeof header.column.columnDef.header === "string"
                          ? header.column.columnDef.header
                          : id;
                      const alignRight = RIGHT_ALIGNED.has(id);
                      const sortable = SORTABLE_COLUMNS.has(id);
                      const activeSort = sortBy === id;
                      return (
                        <TableHead
                          key={header.id}
                          className={cn(alignRight && "text-right", COLUMN_VISIBILITY[id])}
                          aria-sort={
                            activeSort ? (sortOrder === "asc" ? "ascending" : "descending") : sortable ? "none" : undefined
                          }
                        >
                          {sortable ? (
                            <button
                              type="button"
                              onClick={() => toggleSort(id)}
                              className={cn(
                                "inline-flex items-center gap-1 rounded-[3px] font-bold uppercase tracking-[0.08em] transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink",
                                activeSort ? "text-ink" : "text-ink-soft",
                                alignRight && "flex-row-reverse",
                              )}
                            >
                              {label}
                              {activeSort ? (
                                sortOrder === "asc" ? (
                                  <ArrowUp className="size-3" />
                                ) : (
                                  <ArrowDown className="size-3" />
                                )
                              ) : (
                                <ArrowUpDown className="size-3 opacity-45" />
                              )}
                            </button>
                          ) : (
                            label
                          )}
                        </TableHead>
                      );
                    })}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody>
                {rows.map((row) => {
                  const selected = selectedIds.has(row.original.id);
                  return (
                    <TableRow key={row.id} data-state={selected ? "selected" : undefined}>
                      <TableCell className="w-10 pr-0">
                        <SelectCheckbox
                          checked={selected}
                          onChange={(checked) => toggleRow(row.original.id, checked)}
                          label={`Select record ${row.original.receivingNumber}`}
                        />
                      </TableCell>
                      {row.getAllCells().map((cell) => (
                        <TableCell
                          key={cell.id}
                          className={cn(
                            RIGHT_ALIGNED.has(cell.column.id) && "text-right",
                            COLUMN_VISIBILITY[cell.column.id],
                          )}
                        >
                          <table.FlexRender cell={cell} />
                        </TableCell>
                      ))}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            <PaginationBar
              page={page}
              pageSize={pageSize}
              total={data?.total ?? 0}
              totalPages={data?.totalPages ?? 1}
              onPageChange={changePage}
              onPageSizeChange={(next) => {
                clearSelection();
                setPageSize(next);
                setPage(1);
              }}
              itemLabel="records"
            />
          </div>
        )}
      </Card>

      <ImportRecordsDialog open={importOpen} onOpenChange={setImportOpen} />

      <DeleteRecordsDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete ${selectedCount} record${selectedCount === 1 ? "" : "s"}?`}
        description="This removes the selected records and their inspection results. This action cannot be undone."
        confirmLabel="Delete records"
        pending={deleteRecords.isPending}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}
