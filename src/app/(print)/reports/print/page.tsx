import type { Metadata } from "next";
import { getDb } from "@/lib/db/client";
import { requirePageActor } from "@/lib/auth/session";
import { isAppError } from "@/lib/errors";
import { createReportService } from "@/features/reports/server/report-service";
import type { ReportResult } from "@/features/reports/server/report-service";
import { formatDateTime, formatNumber } from "@/lib/format";
import { PrintButton } from "@/components/shared/print-button";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Print Report" };

function formatCell(value: string | number, key: string): string {
  if (typeof value === "number") {
    if (key === "passRate" || key === "defectRate" || key === "rejectRate") return `${value}%`;
    return formatNumber(value);
  }
  return value;
}

export default async function ReportPrintPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requirePageActor(["ADMIN", "SUPER_ADMIN"]);
  const rawParams = await searchParams;
  const params: Record<string, string> = {};
  for (const [key, value] of Object.entries(rawParams)) {
    if (typeof value === "string" && value.length > 0) params[key] = value;
  }

  let report: ReportResult | null = null;
  let errorMessage: string | null = null;
  try {
    report = await createReportService({ db: getDb() }).buildReport(actor, params);
  } catch (error) {
    errorMessage = isAppError(error) ? error.message : "The report could not be generated.";
  }

  return (
    <div>
      <div className="no-print sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-ink bg-white px-4 py-3">
        <p className="text-[13px] font-semibold text-ink">
          Printable report{report ? ` · ${report.title}` : ""}
        </p>
        <PrintButton backHref="/reports" backLabel="Back to reports" />
      </div>

      {!report ? (
        <div className="print-sheet mx-auto my-6 max-w-[900px] border border-ink bg-white p-8 shadow-hard">
          <h1 className="font-serif text-2xl font-semibold text-ink">Report unavailable</h1>
          <p className="mt-2 text-sm text-stone-600">{errorMessage ?? "The report could not be generated."}</p>
        </div>
      ) : (
        <article className="print-sheet mx-auto my-6 max-w-[1100px] border border-ink bg-white p-8 shadow-hard">
          <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-ink pb-4">
            <div>
              <div className="mb-2 flex items-center gap-2">
                <span className="flex size-7 items-center justify-center rounded-[4px] bg-ink text-xs font-black text-white">
                  Q
                </span>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone-500">
                  QCMS · Quality Control Management System
                </p>
              </div>
              <h1 className="mt-1 font-serif text-3xl font-semibold leading-tight text-ink">{report.title}</h1>
              <p className="mt-1 text-xs text-stone-600">
                Generated {formatDateTime(report.generatedAt)} by {report.generatedBy}
              </p>
            </div>
            <div className="text-right text-[11px] text-stone-600">
              <p className="font-semibold uppercase tracking-[0.08em] text-ink">{actor.name}</p>
              <p>{actor.email}</p>
            </div>
          </header>

          <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
            {report.filterSummary.length > 0 ? (
              report.filterSummary.map((line) => (
                <span key={line} className="rounded-[3px] border border-stone-400 px-2 py-1 text-stone-700">
                  {line}
                </span>
              ))
            ) : (
              <span className="rounded-[3px] border border-stone-400 px-2 py-1 text-stone-700">
                No filters — all records
              </span>
            )}
          </div>

          <section className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            {[
              ["Records", formatNumber(report.totals.totalRecords)],
              ["Submitted", formatNumber(report.totals.submittedRecords)],
              ["Completion", `${report.totals.completionRate}%`],
              ["Total received", formatNumber(report.totals.totalReceived)],
              ["PASS", formatNumber(report.totals.totalPass)],
              ["REWORK", formatNumber(report.totals.totalRework)],
              ["REJECT", formatNumber(report.totals.totalReject)],
            ].map(([label, value]) => (
              <div key={label} className="border border-stone-400 px-3 py-2">
                <p className="text-[9px] font-bold uppercase tracking-[0.1em] text-stone-500">{label}</p>
                <p className="tabular mt-0.5 text-lg font-bold text-ink">{value}</p>
              </div>
            ))}
          </section>

          <section className="mt-5">
            {report.table.rows.length === 0 ? (
              <p className="text-sm text-stone-600">No records match the selected filters.</p>
            ) : (
              <table className="w-full border-collapse text-[11.5px]">
                <thead>
                  <tr className="bg-[#1c1917] text-left text-[9.5px] uppercase tracking-[0.08em] text-white">
                    {report.table.columns.map((column) => (
                      <th
                        key={column.key}
                        className={cn(
                          "border border-ink px-2.5 py-2 font-bold",
                          column.align === "right" && "text-right",
                        )}
                      >
                        {column.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {report.table.rows.map((row, rowIndex) => (
                    <tr key={rowIndex} className={cn("break-inside-avoid", rowIndex % 2 === 1 && "bg-stone-50")}>
                      {report.table.columns.map((column) => (
                        <td
                          key={column.key}
                          className={cn(
                            "border border-stone-300 px-2.5 py-1.5 align-top text-ink",
                            column.align === "right" && "tabular text-right",
                            column.key === "receivingNumber" && "font-mono text-[10.5px] font-semibold",
                          )}
                        >
                          {formatCell(row[column.key] ?? "", column.key)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {report.truncated ? (
              <p className="mt-2 text-[11px] italic text-amber-700">
                The report was truncated to 5000 rows. Narrow the filters to include every record.
              </p>
            ) : null}
          </section>

          {report.issueNotes.length > 0 ? (
            <section className="mt-6">
              <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink">
                Inspection issue notes
              </h2>
              <table className="mt-2 w-full border-collapse text-[11.5px]">
                <thead>
                  <tr className="bg-[#44403c] text-left text-[9.5px] uppercase tracking-[0.08em] text-white">
                    <th className="border border-stone-700 px-2.5 py-2">Receiving No.</th>
                    <th className="border border-stone-700 px-2.5 py-2">Parameter</th>
                    <th className="border border-stone-700 px-2.5 py-2">Note</th>
                  </tr>
                </thead>
                <tbody>
                  {report.issueNotes.map((issue, index) => (
                    <tr key={`${issue.receivingNumber}-${issue.parameter}-${index}`} className="break-inside-avoid">
                      <td className="border border-stone-300 px-2.5 py-1.5 font-mono text-[10.5px] font-semibold">
                        {issue.receivingNumber}
                      </td>
                      <td className="border border-stone-300 px-2.5 py-1.5">{issue.parameter}</td>
                      <td className="border border-stone-300 px-2.5 py-1.5">{issue.notes || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ) : null}

          <footer className="mt-8 border-t border-stone-300 pt-3 text-[10px] text-stone-500">
            QCMS report · Generated from live records on {formatDateTime(report.generatedAt)} · Printed by {actor.name}
          </footer>
        </article>
      )}
    </div>
  );
}
