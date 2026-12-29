"use client";

import { useMemo, useState, type ChangeEvent } from "react";
import { Download, Upload } from "lucide-react";
import { toast } from "sonner";
import { buildRecordCsvTemplate, parseReceivingCsv } from "@/features/receiving/csv";
import { useImportRecords } from "@/features/receiving/hooks/use-import-records";
import { useProductOptions } from "@/features/product-options/hooks/use-product-options";
import type { ImportReceivingRecordsResult } from "@/features/receiving/api/receiving-api";
import { getApiErrorMessage } from "@/lib/api/client";
import { cn } from "@/lib/utils";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

function IssueList({
  title,
  tone,
  issues,
}: {
  title: string;
  tone: "reject" | "rework";
  issues: Array<{ line: number; message: string }>;
}) {
  if (issues.length === 0) return null;
  return (
    <div className="space-y-1.5">
      <p
        className={cn(
          "text-[12px] font-bold uppercase tracking-[0.09em]",
          tone === "reject" ? "text-reject" : "text-rework",
        )}
      >
        {title}
      </p>
      <ul
        className={cn(
          "max-h-40 space-y-1 overflow-y-auto rounded-[5px] border p-2.5 text-[12px]",
          tone === "reject"
            ? "border-reject/25 bg-reject-soft/50 text-[#7f1d1d]"
            : "border-rework/25 bg-rework-soft/50 text-[#78350f]",
        )}
      >
        {issues.slice(0, 30).map((issue, index) => (
          <li key={`${issue.line}-${index}`}>
            {issue.line > 0 ? `Line ${issue.line}: ` : ""}
            {issue.message}
          </li>
        ))}
      </ul>
      {issues.length > 30 ? (
        <p className="text-[11px] text-muted">Showing the first 30 rows.</p>
      ) : null}
    </div>
  );
}

export function ImportRecordsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const importMutation = useImportRecords();
  const productOptionsQuery = useProductOptions();
  const templateCsv = useMemo(() => {
    const data = productOptionsQuery.data;
    const category = data?.categories[0];
    const size = category ? data?.sizes.find((item) => item.categoryId === category.id) : undefined;
    return buildRecordCsvTemplate({
      category: category?.name,
      color: data?.colors[0]?.name,
      size: size?.name,
    });
  }, [productOptionsQuery.data]);
  const [csvText, setCsvText] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [result, setResult] = useState<ImportReceivingRecordsResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const parsed = useMemo(() => (csvText.trim().length > 0 ? parseReceivingCsv(csvText) : null), [csvText]);
  const pending = importMutation.isPending;

  function reset() {
    setCsvText("");
    setFileName(null);
    setFileError(null);
    setResult(null);
    setError(null);
  }

  function close() {
    if (pending) return;
    reset();
    onOpenChange(false);
  }

  async function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setFileError(null);
    setResult(null);
    setError(null);
    if (file.size > 300_000) {
      setFileError("The file is larger than 300 KB. Split it into smaller files.");
      return;
    }
    try {
      const text = await file.text();
      setCsvText(text);
      setFileName(file.name);
    } catch {
      setFileError("Could not read the file. Try again.");
    }
  }

  function downloadTemplate() {
    const blob = new Blob([templateCsv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "qcms-import-template.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function submitImport() {
    setError(null);
    setResult(null);
    try {
      const response = await importMutation.mutateAsync(csvText);
      setResult(response);
      const skippedNote =
        response.skipped > 0
          ? ` ${response.skipped} duplicate row${response.skipped === 1 ? "" : "s"} skipped.`
          : "";
      const failedNote =
        response.failed > 0
          ? ` ${response.failed} row${response.failed === 1 ? "" : "s"} failed.`
          : "";
      if (response.created > 0 && response.failed === 0 && response.skipped === 0) {
        toast.success(`${response.created} record${response.created === 1 ? "" : "s"} imported.`);
        reset();
        onOpenChange(false);
      } else if (response.created > 0) {
        toast.warning(
          `${response.created} record${response.created === 1 ? "" : "s"} imported.${skippedNote}${failedNote}`,
        );
      } else if (response.skipped > 0 && response.failed === 0) {
        toast.info(`No new records.${skippedNote}`);
      } else {
        toast.error("No records were imported. Check the errors below.");
      }
    } catch (caught) {
      setError(getApiErrorMessage(caught));
    }
  }

  const errorsToShow =
    result && result.errors.length > 0
      ? result.errors
      : parsed?.fatal
        ? [{ line: 0, message: parsed.fatal }]
        : (parsed?.rows ?? [])
            .filter((row) => row.errors.length > 0)
            .map((row) => ({ line: row.line, message: row.errors.join(" ") }));
  const readyRows = (parsed?.rows ?? []).filter((row) => row.errors.length === 0).slice(0, 5);

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Import records from CSV</DialogTitle>
          <DialogDescription>
            Add existing records in one file. Imported records start as DRAFT so QC can check them. Up to 500
            rows per import.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          {error ? (
            <Alert variant="error">
              <span>{error}</span>
            </Alert>
          ) : null}
          {fileError ? (
            <Alert variant="error">
              <span>{fileError}</span>
            </Alert>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={downloadTemplate}>
              <Download />
              Download CSV template
            </Button>
            <Label
              htmlFor="import-csv-file"
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[4px] border border-line bg-white px-3 text-[13px] font-semibold shadow-hard-sm hover:border-ink"
            >
              <Upload className="size-4" />
              Choose CSV file
            </Label>
            <input
              id="import-csv-file"
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              onChange={(event) => void onFileChange(event)}
            />
            {fileName ? <span className="text-xs text-muted">{fileName}</span> : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="import-csv-text">Or paste CSV text</Label>
            <Textarea
              id="import-csv-text"
              value={csvText}
              onChange={(event) => {
                setCsvText(event.target.value);
                setResult(null);
                setError(null);
              }}
              placeholder={"receiving_date,supplier,product,total_received,received_by,pass,rework,reject\n2026-01-15,PT Contoh,Leather Tote Bag,100,Rina,90,8,2"}
              rows={6}
              className="font-mono text-[12px]"
            />
            <p className="text-[11px] leading-relaxed text-muted">
              Required columns: receiving_date, supplier, product, total_received, received_by, pass, rework,
              reject. Optional: category, color, size, qc_by_email, final_decision, notes. The template uses
              the current category, color, and size values. Dates use YYYY-MM-DD.
            </p>
          </div>

          {parsed ? (
            parsed.fatal ? (
              <Alert variant="error">
                <span>{parsed.fatal}</span>
              </Alert>
            ) : (
              <div className="space-y-2 rounded-[5px] border border-line bg-paper/60 p-3 text-[13px]">
                <p className="font-semibold text-ink">
                  {parsed.rows.length} row{parsed.rows.length === 1 ? "" : "s"} found · {parsed.validCount} ready
                  {parsed.rows.length - parsed.validCount > 0
                    ? ` · ${parsed.rows.length - parsed.validCount} with errors`
                    : ""}
                </p>
                {readyRows.length > 0 ? (
                  <ul className="space-y-1 font-mono text-[11px] text-ink-soft">
                    {readyRows.map((row) => (
                      <li key={row.line} className="truncate">
                        Line {row.line}: {row.receivingDate} · {row.supplier} · {row.product} ·{" "}
                        {row.totalReceived}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            )
          ) : null}

          <IssueList
            title={result ? "Rows not imported" : "Rows with errors (skipped on import)"}
            tone="reject"
            issues={errorsToShow}
          />

          <IssueList
            title="Skipped duplicates"
            tone="rework"
            issues={result?.skippedRows ?? []}
          />

          {result && (result.created > 0 || result.skipped > 0) ? (
            <Alert variant={result.failed > 0 ? "warning" : "success"}>
              <span>
                Imported {result.created} record{result.created === 1 ? "" : "s"}.
                {result.skipped > 0
                  ? ` ${result.skipped} duplicate row${result.skipped === 1 ? "" : "s"} skipped.`
                  : ""}
                {result.failed > 0 ? ` ${result.failed} row${result.failed === 1 ? "" : "s"} failed.` : ""}
              </span>
            </Alert>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={close} disabled={pending}>
            Close
          </Button>
          <Button
            type="button"
            onClick={() => void submitImport()}
            disabled={pending || !parsed || Boolean(parsed.fatal) || parsed.validCount === 0}
          >
            <Upload />
            {pending
              ? "Importing…"
              : parsed
                ? `Import ${parsed.validCount} record${parsed.validCount === 1 ? "" : "s"}`
                : "Import records"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
