import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDb } from "@/lib/db/client";
import { requireActor } from "@/lib/auth/session";
import { isAppError } from "@/lib/errors";
import { createQcService } from "@/features/qc/server/qc-service";
import type { ReceivingRecordDetail } from "@/features/qc/server/qc-service";
import { FINAL_DECISION_META } from "@/features/qc/constants";
import { loadInspectionParameters } from "@/features/settings/server/parameter-service";
import { quantityTotal } from "@/features/qc/rules";
import { formatDate, formatDateTime, formatNumber } from "@/lib/format";
import { PrintButton } from "@/components/shared/print-button";
import { DecisionBadge, StatusBadge } from "@/components/shared/status-badges";

export const metadata: Metadata = { title: "Print QC Record" };

function PrintField({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-b border-stone-300 py-2">
      <dt className="text-[9px] font-bold uppercase tracking-[0.12em] text-stone-500">{label}</dt>
      <dd className="mt-0.5 text-[13px] font-medium text-stone-900">{value}</dd>
    </div>
  );
}

export default async function ReceivingPrintPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const actor = await requireActor();
  const { id } = await params;

  let record: ReceivingRecordDetail;
  try {
    record = await createQcService({ db: getDb() }).getRecord(actor, id);
  } catch (error) {
    if (isAppError(error) && (error.status === 404 || error.status === 403)) {
      notFound();
    }
    throw error;
  }

  const parameters = await loadInspectionParameters(getDb());
  const checkByKey = new Map(record.checks.map((check) => [check.parameterKey, check]));
  const sum = quantityTotal(record.summary);
  const printedAt = formatDateTime(new Date().toISOString());

  return (
    <div>
      <div className="no-print sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-ink bg-white px-4 py-3">
        <p className="text-[13px] font-semibold text-ink">
          Printable QC report · {record.receivingNumber}
        </p>
        <PrintButton backHref={`/receiving/${record.id}`} backLabel="Back to record" />
      </div>

      <article className="print-sheet mx-auto my-6 max-w-[900px] border border-ink bg-white p-8 shadow-hard">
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
            <h1 className="mt-1 font-serif text-3xl font-semibold leading-tight text-ink">
              Receiving &amp; QC Inspection Record
            </h1>
            <p className="mt-1 font-mono text-sm font-semibold text-ink">{record.receivingNumber}</p>
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <StatusBadge status={record.status} />
            <DecisionBadge decision={record.finalDecision} />
          </div>
        </header>

        <section className="mt-5">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink">
            Section A — Receiving information
          </h2>
          <dl className="mt-2 grid grid-cols-2 gap-x-8 sm:grid-cols-4">
            <PrintField label="Receiving number" value={record.receivingNumber} />
            <PrintField label="Receiving date" value={formatDate(record.receivingDate)} />
            <PrintField label="Supplier / Production" value={record.supplier} />
            <PrintField label="Product" value={record.product} />
            <PrintField label="Category" value={record.category ?? "—"} />
            <PrintField label="Color" value={record.color ?? "—"} />
            <PrintField label="Size" value={record.size ?? "—"} />
            <PrintField label="Total received quantity" value={formatNumber(record.totalReceived)} />
            <PrintField label="Received by" value={record.receivedBy} />
            <PrintField label="QC by" value={record.qcBy?.name ?? "—"} />
            <PrintField label="Created by" value={record.createdBy.name} />
            <PrintField
              label="Submitted at"
              value={
                record.submittedAt
                  ? formatDateTime(record.submittedAt)
                  : record.status === "REOPENED"
                    ? "Pending resubmission"
                    : "Not submitted"
              }
            />
          </dl>
          <div className="mt-3">
            <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-stone-500">Notes</p>
            <p className="mt-1 whitespace-pre-wrap text-[13px] leading-relaxed text-ink">
              {record.notes && record.notes.length > 0 ? record.notes : "—"}
            </p>
          </div>
        </section>

        <section className="mt-6 break-inside-avoid">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink">
            Section B — QC quantity summary
          </h2>
          <table className="mt-2 w-full border-collapse text-[13px]">
            <thead>
              <tr className="bg-[#1c1917] text-left text-[10px] uppercase tracking-[0.1em] text-white">
                <th className="border border-ink px-3 py-2">Total Received</th>
                <th className="border border-ink px-3 py-2 text-right">PASS</th>
                <th className="border border-ink px-3 py-2 text-right">Rework / Treatment</th>
                <th className="border border-ink px-3 py-2 text-right">REJECT</th>
              </tr>
            </thead>
            <tbody>
              <tr className="tabular text-[15px] font-semibold">
                <td className="border border-stone-400 px-3 py-2.5">{formatNumber(record.totalReceived)}</td>
                <td className="border border-stone-400 px-3 py-2.5 text-right">{formatNumber(record.summary.passQuantity)}</td>
                <td className="border border-stone-400 px-3 py-2.5 text-right">{formatNumber(record.summary.reworkQuantity)}</td>
                <td className="border border-stone-400 px-3 py-2.5 text-right">{formatNumber(record.summary.rejectQuantity)}</td>
              </tr>
            </tbody>
          </table>
          <p className="mt-1.5 text-xs text-stone-600">
            PASS + REWORK + REJECT = {formatNumber(sum)}{" "}
            {sum === record.totalReceived
              ? "(matches Total Received)"
              : `(does not match Total Received: ${formatNumber(record.totalReceived)})`}
          </p>
        </section>

        <section className="mt-6">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink">
            Section C — Main findings
          </h2>
          <table className="mt-2 w-full border-collapse text-[12px]">
            <thead>
              <tr className="bg-[#1c1917] text-left text-[10px] uppercase tracking-[0.1em] text-white">
                <th className="w-8 border border-ink px-2 py-2">#</th>
                <th className="border border-ink px-3 py-2">Inspection parameter</th>
                <th className="w-24 border border-ink px-3 py-2">Result</th>
                <th className="border border-ink px-3 py-2">Notes</th>
              </tr>
            </thead>
            <tbody>
              {parameters.map((parameter, index) => {
                const check = checkByKey.get(parameter.key);
                return (
                  <tr key={parameter.key} className="break-inside-avoid align-top">
                    <td className="border border-stone-400 px-2 py-2 text-center tabular text-stone-500">
                      {index + 1}
                    </td>
                    <td className="border border-stone-400 px-3 py-2 font-medium text-ink">{parameter.label}</td>
                    <td className="border border-stone-400 px-3 py-2 font-bold uppercase tracking-[0.05em]">
                      {check ? check.result : "—"}
                    </td>
                    <td className="border border-stone-400 px-3 py-2 whitespace-pre-wrap text-stone-700">
                      {check?.notes && check.notes.length > 0 ? check.notes : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>

        <section className="mt-6 break-inside-avoid">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink">
            Section D — Final QC decision
          </h2>
          {record.finalDecision ? (
            <div className="mt-2 border border-stone-400 p-3">
              <p className="text-sm font-bold uppercase tracking-[0.06em] text-ink">
                {FINAL_DECISION_META[record.finalDecision].label}
              </p>
              <p className="mt-1 text-xs text-stone-600">
                {FINAL_DECISION_META[record.finalDecision].description}
              </p>
            </div>
          ) : (
            <p className="mt-2 text-[13px] text-stone-600">No final decision recorded.</p>
          )}
        </section>

        <section className="mt-10 grid grid-cols-3 gap-6 break-inside-avoid text-center text-[11px]">
          {[
            { role: "Received by", name: record.receivedBy },
            { role: "QC by", name: record.qcBy?.name ?? "—" },
            { role: "Created by", name: record.createdBy.name },
          ].map((entry) => (
            <div key={entry.role}>
              <div className="mx-auto h-10 border-b border-ink" />
              <p className="mt-1.5 font-semibold uppercase tracking-[0.08em] text-ink">{entry.role}</p>
              <p className="mt-0.5 text-stone-600">{entry.name}</p>
            </div>
          ))}
        </section>

        <footer className="mt-8 flex flex-wrap justify-between gap-2 border-t border-stone-300 pt-3 text-[10px] text-stone-500">
          <span>Generated on {printedAt} · Printed by {actor.name}</span>
          <span>Record created {formatDateTime(record.createdAt)} · Last updated {formatDateTime(record.updatedAt)}</span>
        </footer>
      </article>
    </div>
  );
}
