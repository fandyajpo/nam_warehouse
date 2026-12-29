"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  CircleAlert,
  CircleDashed,
  Clock,
  History,
  Pencil,
  Printer,
  RotateCcw,
  Send,
  Trash2,
  Undo2,
} from "lucide-react";
import { toast } from "sonner";
import type { Actor } from "@/types/domain";
import { FINAL_DECISION_META, RECORD_STATUS_META } from "@/features/qc/constants";
import type { InspectionParameter } from "@/features/qc/constants";
import { getDecisionQuantityError, quantityTotal } from "@/features/qc/rules";
import { canDeleteRecords, canRollbackRecords } from "@/lib/permissions";
import type { ReceivingRecordDetail } from "@/features/qc/server/qc-service";
import type { AuditLogEntry } from "@/features/audit/server/audit-service";
import { useReopenRecord } from "@/features/receiving/hooks/use-reopen-record";
import { useSubmitRecord } from "@/features/receiving/hooks/use-submit-record";
import { useRollbackRecord } from "@/features/receiving/hooks/use-rollback-record";
import { useDeleteRecords } from "@/features/receiving/hooks/use-delete-records";
import { DeleteRecordsDialog } from "./delete-records-dialog";
import { getApiErrorMessage, getValidationIssues, type QcIssue } from "@/lib/api/client";
import { formatDate, formatDateTime, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/shared/page-header";
import { DecisionBadge, StatusBadge } from "@/components/shared/status-badges";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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

const AUDIT_ACTION_LABELS: Record<string, string> = {
  "qc.created": "Record created",
  "qc.updated": "Record edited",
  "qc.submitted": "Record submitted",
  "qc.reopened": "Record reopened",
  "qc.rolled_back": "Record rolled back",
  "qc.deleted": "Record deleted",
};

const SNAPSHOT_FIELD_LABELS: Array<[string, string]> = [
  ["status", "Status"],
  ["receivingDate", "Receiving date"],
  ["supplier", "Supplier / production"],
  ["product", "Product"],
  ["category", "Category"],
  ["color", "Color"],
  ["size", "Size"],
  ["totalReceived", "Total received"],
  ["receivedBy", "Received by"],
  ["qcBy", "QC by"],
  ["finalDecision", "Final decision"],
  ["notes", "Notes"],
  ["summary", "Quantities"],
  ["checks", "Inspection results"],
];

interface HistoryChange {
  label: string;
  before: string;
  after: string;
}

function formatSnapshotValue(
  key: string,
  value: unknown,
  userNames: Map<string, string>,
): string {
  if (value === null || value === undefined || value === "") return "—";
  if (key === "status" && typeof value === "string") {
    const meta = RECORD_STATUS_META[value as keyof typeof RECORD_STATUS_META];
    return meta ? meta.label : value;
  }
  if (key === "finalDecision" && typeof value === "string") {
    const meta = FINAL_DECISION_META[value as keyof typeof FINAL_DECISION_META];
    return meta ? meta.label : value;
  }
  if (key === "qcBy" && typeof value === "string") {
    return userNames.get(value) ?? "Unknown user";
  }
  if (key === "summary" && typeof value === "object" && value !== null) {
    const summary = value as Record<string, unknown>;
    return `PASS ${formatNumber(Number(summary.passQuantity ?? 0))} · REWORK ${formatNumber(
      Number(summary.reworkQuantity ?? 0),
    )} · REJECT ${formatNumber(Number(summary.rejectQuantity ?? 0))}`;
  }
  return String(value);
}

function checkResultText(item: unknown): string {
  if (!item || typeof item !== "object") return "Not inspected";
  const check = item as Record<string, unknown>;
  const result = typeof check.result === "string" ? check.result : "";
  const note = typeof check.notes === "string" && check.notes.length > 0 ? ` — ${check.notes}` : "";
  return `${result}${note}`;
}

function snapshotChanges(
  previous: Record<string, unknown>,
  next: Record<string, unknown>,
  parameterLabels: Map<string, string>,
  userNames: Map<string, string>,
): HistoryChange[] {
  const changes: HistoryChange[] = [];
  for (const [key, label] of SNAPSHOT_FIELD_LABELS) {
    // Only compare fields the older snapshot stored, so summary-only entries
    // (like a submit) do not list every field as changed.
    if (!(key in previous)) continue;
    if (key === "checks") {
      // Compare each inspection parameter on its own so only changed items show.
      const beforeChecks = Array.isArray(previous.checks) ? previous.checks : [];
      const afterChecks = Array.isArray(next.checks) ? next.checks : [];
      const keys: string[] = [];
      for (const item of [...beforeChecks, ...afterChecks]) {
        if (item && typeof item === "object") {
          const parameterKey = (item as Record<string, unknown>).parameterKey;
          if (typeof parameterKey === "string" && !keys.includes(parameterKey)) keys.push(parameterKey);
        }
      }
      for (const parameterKey of keys) {
        const beforeItem = beforeChecks.find(
          (item) => (item as Record<string, unknown> | null)?.parameterKey === parameterKey,
        );
        const afterItem = afterChecks.find(
          (item) => (item as Record<string, unknown> | null)?.parameterKey === parameterKey,
        );
        const before = checkResultText(beforeItem);
        const after = checkResultText(afterItem);
        if (before !== after) {
          changes.push({
            label: `Inspection — ${parameterLabels.get(parameterKey) ?? parameterKey}`,
            before,
            after,
          });
        }
      }
      continue;
    }
    const before = formatSnapshotValue(key, previous[key], userNames);
    const after = formatSnapshotValue(key, next[key], userNames);
    if (before !== after) changes.push({ label, before, after });
  }
  return changes;
}

/** Old snapshot that holds a full editable record version, if any. */
function restorableSnapshot(value: unknown): Record<string, unknown> | null {
  const snapshot = readingObject(value);
  if (!snapshot) return null;
  if (typeof snapshot.receivingDate !== "string") return null;
  if (typeof snapshot.totalReceived !== "number") return null;
  if (!readingObject(snapshot.summary)) return null;
  if (!Array.isArray(snapshot.checks)) return null;
  return snapshot;
}

function readingObject(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function auditDetail(entry: AuditLogEntry): string | null {
  const next = readingObject(entry.newValue);
  const previous = readingObject(entry.oldValue);
  if (!next) return null;
  if (entry.action === "qc.reopened" && typeof next.reason === "string") {
    return `Reason: ${next.reason}`;
  }
  if (entry.action === "qc.submitted") {
    const parts: string[] = [];
    if (typeof next.finalDecision === "string") {
      const meta = FINAL_DECISION_META[next.finalDecision as keyof typeof FINAL_DECISION_META];
      if (meta) parts.push(`Decision: ${meta.label}`);
    }
    if (typeof next.passQuantity === "number" && typeof next.reworkQuantity === "number" && typeof next.rejectQuantity === "number") {
      parts.push(`PASS ${next.passQuantity} · REWORK ${next.reworkQuantity} · REJECT ${next.rejectQuantity}`);
    }
    return parts.length > 0 ? parts.join(" · ") : null;
  }
  if (entry.action === "qc.updated") {
    if (previous && typeof previous.status === "string" && previous.status !== "SUBMITTED") {
      return "Fields or inspection results changed while in draft / reopened state.";
    }
    return "Fields or inspection results changed.";
  }
  return null;
}

function InfoItem({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[10px] font-bold uppercase tracking-[0.1em] text-muted">{label}</dt>
      <dd className="mt-1 text-sm leading-snug text-ink">{children}</dd>
    </div>
  );
}

export function RecordDetail({
  actor,
  record,
  history,
  parameters,
}: {
  actor: Actor;
  record: ReceivingRecordDetail;
  history: AuditLogEntry[] | null;
  parameters: InspectionParameter[];
}) {
  const router = useRouter();
  const submitRecord = useSubmitRecord();
  const reopenRecord = useReopenRecord();
  const rollbackRecord = useRollbackRecord();
  const deleteRecords = useDeleteRecords();
  const submitting = submitRecord.isPending;
  const reopening = reopenRecord.isPending;
  const canDelete = canDeleteRecords(actor.role);
  const canRollback = canRollbackRecords(actor.role);
  const parameterLabels = new Map(parameters.map((parameter) => [parameter.key, parameter.label]));
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [rollbackTarget, setRollbackTarget] = useState<AuditLogEntry | null>(null);
  const [rollbackError, setRollbackError] = useState<string | null>(null);
  const [submitOpen, setSubmitOpen] = useState(false);
  const [submitIssues, setSubmitIssues] = useState<QcIssue[]>([]);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [reopenOpen, setReopenOpen] = useState(false);
  const [reopenReason, setReopenReason] = useState("");
  const [reopenError, setReopenError] = useState<string | null>(null);

  const checkByKey = new Map(record.checks.map((check) => [check.parameterKey, check]));
  const quantitySum = quantityTotal(record.summary);
  const quantitiesBalanced = quantitySum === record.totalReceived;
  const decisionError = record.finalDecision
    ? getDecisionQuantityError(record.finalDecision, record.totalReceived, record.summary)
    : "No final decision has been selected.";

  async function confirmSubmit() {
    setSubmitIssues([]);
    setSubmitError(null);
    try {
      await submitRecord.mutateAsync(record.id);
      toast.success(`QC record ${record.receivingNumber} submitted.`);
      setSubmitOpen(false);
      router.refresh();
    } catch (error) {
      setSubmitIssues(getValidationIssues(error));
      setSubmitError(getApiErrorMessage(error));
    }
  }

  async function confirmRollback() {
    if (!rollbackTarget) return;
    setRollbackError(null);
    try {
      await rollbackRecord.mutateAsync({ id: record.id, auditId: rollbackTarget.id });
      toast.success(`Record ${record.receivingNumber} was rolled back to the earlier version.`);
      setRollbackTarget(null);
      router.refresh();
    } catch (error) {
      setRollbackError(getApiErrorMessage(error));
    }
  }

  async function confirmDelete() {
    try {
      await deleteRecords.mutateAsync([record.id]);
      toast.success(`Record ${record.receivingNumber} deleted.`);
      setDeleteOpen(false);
      router.push("/receiving");
      router.refresh();
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    }
  }

  async function confirmReopen() {
    const reason = reopenReason.trim();
    if (reason.length < 5) {
      setReopenError("Give a short reason for reopening (at least 5 characters).");
      return;
    }
    setReopenError(null);
    try {
      await reopenRecord.mutateAsync({ id: record.id, reason });
      toast.success(`QC record ${record.receivingNumber} reopened for correction.`);
      setReopenOpen(false);
      setReopenReason("");
      router.refresh();
    } catch (error) {
      setReopenError(getApiErrorMessage(error));
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <Link
          href="/receiving"
          className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-ink-soft underline-offset-2 hover:text-ink hover:underline"
        >
          <ArrowLeft className="size-3.5" />
          Back to QC records
        </Link>
        <PageHeader
          eyebrow="Receiving / QC record"
          title={record.receivingNumber}
          description={`${record.supplier} · ${record.product}${[record.category, record.color, record.size].filter(Boolean).map((value) => ` · ${value}`).join("")} · Received ${formatDate(record.receivingDate)}`}
          actions={
            <>
              {canDelete ? (
                <Button
                  type="button"
                  variant="outline"
                  className="text-reject hover:border-reject/40 hover:bg-reject-soft"
                  onClick={() => setDeleteOpen(true)}
                >
                  <Trash2 />
                  Delete
                </Button>
              ) : null}
              <Button asChild variant="outline">
                <Link href={`/receiving/${record.id}/print`}>
                  <Printer />
                  Print
                </Link>
              </Button>
              {record.permissions.canEdit ? (
                <Button asChild variant="outline">
                  <Link href={`/receiving/${record.id}/edit`}>
                    <Pencil />
                    Edit
                  </Link>
                </Button>
              ) : null}
              {record.permissions.canReopen ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setReopenError(null);
                    setReopenOpen(true);
                  }}
                >
                  <RotateCcw />
                  Reopen
                </Button>
              ) : null}
              {record.permissions.canSubmit ? (
                <Button
                  type="button"
                  onClick={() => {
                    setSubmitIssues([]);
                    setSubmitError(null);
                    setSubmitOpen(true);
                  }}
                >
                  <Send />
                  Submit record
                </Button>
              ) : null}
            </>
          }
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={record.status} />
        <DecisionBadge decision={record.finalDecision} />
        {record.status === "SUBMITTED" ? (
          <span className="text-xs text-muted">
            Submitted and locked. An admin can reopen it if a correction is needed.
          </span>
        ) : null}
        {record.status === "REOPENED" ? (
          <span className="text-xs text-muted">
            Reopened for correction. Edit the record and submit it again.
          </span>
        ) : null}
      </div>

      {record.status === "DRAFT" || record.status === "REOPENED" ? (
        !quantitiesBalanced || Boolean(decisionError) ? (
          <Alert variant="warning">
            <CircleAlert />
            <div className="space-y-1">
              <p className="font-semibold">This record is not ready to submit yet.</p>
              <ul className="list-disc space-y-0.5 pl-4">
                {!quantitiesBalanced ? (
                  <li>
                    PASS + REWORK + REJECT = {formatNumber(quantitySum)}, but Total Received ={" "}
                    {formatNumber(record.totalReceived)}.
                  </li>
                ) : null}
                {decisionError ? <li>{decisionError}</li> : null}
              </ul>
            </div>
          </Alert>
        ) : null
      ) : null}

      {/* SECTION A */}
      <Card>
        <CardHeader>
          <CardTitle>Section A — Receiving information</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
            <InfoItem label="Receiving number">
              <span className="font-mono text-[13px] font-semibold">{record.receivingNumber}</span>
            </InfoItem>
            <InfoItem label="Receiving date">{formatDate(record.receivingDate)}</InfoItem>
            <InfoItem label="Supplier / Production">{record.supplier}</InfoItem>
            <InfoItem label="Product">{record.product}</InfoItem>
            <InfoItem label="Category">{record.category ?? "—"}</InfoItem>
            <InfoItem label="Color">{record.color ?? "—"}</InfoItem>
            <InfoItem label="Size">{record.size ?? "—"}</InfoItem>
            <InfoItem label="Total received quantity">
              <span className="tabular font-semibold">{formatNumber(record.totalReceived)}</span>
            </InfoItem>
            <InfoItem label="Received by">{record.receivedBy}</InfoItem>
            <InfoItem label="QC by">
              {record.qcBy ? (
                <span className="inline-flex items-center gap-1.5">
                  {record.qcBy.name}
                  {record.qcBy.id === actor.id ? (
                    <Badge tone="accent" className="normal-case tracking-normal">
                      You
                    </Badge>
                  ) : null}
                </span>
              ) : (
                <span className="text-muted">Unassigned</span>
              )}
            </InfoItem>
            <InfoItem label="Created by">
              <span className="inline-flex items-center gap-1.5">
                {record.createdBy.name}
                {record.createdBy.id === actor.id ? (
                  <Badge tone="neutral" className="normal-case tracking-normal">
                    You
                  </Badge>
                ) : null}
              </span>
            </InfoItem>
            <InfoItem label="Submitted at">
              {record.submittedAt
                ? formatDateTime(record.submittedAt)
                : record.status === "REOPENED"
                  ? "Pending resubmission"
                  : "Not submitted"}
            </InfoItem>
          </dl>
          <div className="mt-5 border-t border-line pt-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-muted">Notes</p>
            <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-ink">
              {record.notes && record.notes.length > 0 ? record.notes : <span className="text-muted">No notes.</span>}
            </p>
          </div>
        </CardContent>
      </Card>

      {/* SECTION B */}
      <Card>
        <CardHeader>
          <CardTitle>Section B — QC quantity summary</CardTitle>
          <CardDescription>
            PASS + REWORK / TREATMENT + REJECT must equal Total Received.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-[5px] border border-line bg-paper/70 p-3.5">
              <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-muted">Total received</p>
              <p className="tabular mt-1.5 font-serif text-3xl font-semibold leading-none text-ink">
                {formatNumber(record.totalReceived)}
              </p>
            </div>
            <div className="rounded-[5px] border border-pass/25 bg-pass-soft/60 p-3.5">
              <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-accent-strong">PASS</p>
              <p className="tabular mt-1.5 font-serif text-3xl font-semibold leading-none text-accent-strong">
                {formatNumber(record.summary.passQuantity)}
              </p>
            </div>
            <div className="rounded-[5px] border border-rework/25 bg-rework-soft/70 p-3.5">
              <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#92400e]">Rework / treatment</p>
              <p className="tabular mt-1.5 font-serif text-3xl font-semibold leading-none text-[#92400e]">
                {formatNumber(record.summary.reworkQuantity)}
              </p>
            </div>
            <div className="rounded-[5px] border border-reject/25 bg-reject-soft/70 p-3.5">
              <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#991b1b]">REJECT</p>
              <p className="tabular mt-1.5 font-serif text-3xl font-semibold leading-none text-[#991b1b]">
                {formatNumber(record.summary.rejectQuantity)}
              </p>
            </div>
          </div>
          <p
            className={cn(
              "tabular mt-3 text-[13px] font-semibold",
              quantitiesBalanced ? "text-accent-strong" : "text-[#92400e]",
            )}
          >
            {formatNumber(record.summary.passQuantity)} + {formatNumber(record.summary.reworkQuantity)} +{" "}
            {formatNumber(record.summary.rejectQuantity)} = {formatNumber(quantitySum)}{" "}
            {quantitiesBalanced ? (
              <span>— matches Total Received ({formatNumber(record.totalReceived)})</span>
            ) : (
              <span>— does not match Total Received ({formatNumber(record.totalReceived)})</span>
            )}
          </p>
        </CardContent>
      </Card>

      {/* SECTION C */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>Section C — Main findings</CardTitle>
            <CardDescription>Result for each of the ten inspection parameters.</CardDescription>
          </div>
          <Badge tone="outline">
            {record.checks.length} / {parameters.length} inspected
          </Badge>
        </CardHeader>
        <div className="border-t border-line">
          {parameters.map((parameter, index) => {
            const check = checkByKey.get(parameter.key);
            return (
              <div
                key={parameter.key}
                className={cn(
                  "grid grid-cols-1 gap-2 border-b border-line px-4 py-3 last:border-b-0 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] sm:items-start sm:gap-6",
                  check?.result === "ISSUE" && "bg-reject-soft/25",
                )}
              >
                <div className="flex items-start gap-2.5">
                  <span className="tabular mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-[3px] border border-line bg-white text-[10px] font-bold text-muted">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div>
                    <p className="text-[13px] font-semibold text-ink">{parameter.label}</p>
                    <p className="mt-0.5 text-xs text-muted">{parameter.hint}</p>
                  </div>
                </div>
                <div className="pl-7 sm:pl-0">
                  {check ? (
                    <>
                      <Badge tone={check.result === "OK" ? "pass" : "reject"}>
                        {check.result === "OK" ? <Check className="size-3" /> : <CircleAlert className="size-3" />}
                        {check.result}
                      </Badge>
                      {check.notes && check.notes.length > 0 ? (
                        <p className="mt-1.5 whitespace-pre-wrap text-[13px] leading-relaxed text-ink-soft">
                          {check.notes}
                        </p>
                      ) : null}
                    </>
                  ) : (
                    <Badge tone="draft">
                      <CircleDashed className="size-3" />
                      Not inspected
                    </Badge>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* SECTION D */}
      <Card>
        <CardHeader>
          <CardTitle>Section D — Final QC decision</CardTitle>
          <CardDescription>One final decision for the whole record. Submission requires it to match the item quantities.</CardDescription>
        </CardHeader>
        <CardContent>
          {record.finalDecision ? (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <DecisionBadge decision={record.finalDecision} />
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-soft">
                  {FINAL_DECISION_META[record.finalDecision].description}
                </p>
              </div>
              {quantityTotal(record.summary) === record.totalReceived && !decisionError ? (
                <Badge tone="pass" className="w-fit shrink-0">
                  <Check className="size-3" />
                  Consistent with quantities
                </Badge>
              ) : (
                <Badge tone="hold" className="w-fit shrink-0">
                  Does not match quantities
                </Badge>
              )}
            </div>
          ) : (
            <p className="text-sm text-muted">No final QC decision has been selected for this record.</p>
          )}
        </CardContent>
      </Card>

      {/* HISTORY */}
      {history ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <History className="size-3.5" />
              Record history
            </CardTitle>
            <CardDescription>
              What changed, when it changed, and who changed it. Administrators can roll back to an earlier
              version. A submitted record must be reopened before rollback. Only administrators can see this
              list.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {history.length === 0 ? (
              <p className="text-sm text-muted">No changes recorded yet.</p>
            ) : (
              <ol className="space-y-3">
                {history.map((entry) => {
                  const previous = readingObject(entry.oldValue);
                  const next = readingObject(entry.newValue) ?? {};
                  const userNames = new Map<string, string>(Object.entries(entry.userNames ?? {}));
                  if (record.createdBy) userNames.set(record.createdBy.id, record.createdBy.name);
                  if (record.qcBy) userNames.set(record.qcBy.id, record.qcBy.name);
                  const changes =
                    previous && entry.action !== "qc.created" && entry.action !== "qc.deleted"
                      ? snapshotChanges(previous, next, parameterLabels, userNames)
                      : [];
                  const reason = entry.action === "qc.reopened" && typeof next.reason === "string" ? next.reason : null;
                  const canRestore =
                    canRollback && record.status !== "SUBMITTED" && restorableSnapshot(entry.oldValue) !== null;
                  const detail = !reason && changes.length === 0 ? auditDetail(entry) : null;
                  return (
                    <li key={entry.id} className="flex gap-3">
                      <span className="mt-1 flex size-6 shrink-0 items-center justify-center rounded-full border border-line bg-paper">
                        <Clock className="size-3 text-muted" />
                      </span>
                      <div className="min-w-0 flex-1 border-b border-line pb-3 last:border-0 last:pb-0">
                        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                              <p className="text-[13px] font-semibold text-ink">
                                {AUDIT_ACTION_LABELS[entry.action] ?? entry.action}
                              </p>
                              <span className="text-xs text-muted">by {entry.actorName}</span>
                            </div>
                            <p className="tabular text-[11px] text-muted">
                              {formatDateTime(entry.createdAt)}
                            </p>
                          </div>
                          {canRestore ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setRollbackError(null);
                                setRollbackTarget(entry);
                              }}
                              disabled={rollbackRecord.isPending}
                            >
                              <Undo2 />
                              Rollback
                            </Button>
                          ) : null}
                        </div>
                        {reason ? (
                          <p className="mt-1 text-[13px] leading-relaxed text-ink-soft">Reason: {reason}</p>
                        ) : null}
                        {detail ? (
                          <p className="mt-1 text-[13px] leading-relaxed text-ink-soft">{detail}</p>
                        ) : null}
                        {changes.length > 0 ? (
                          <ul className="mt-2 space-y-1.5 rounded-[8px] border border-line bg-paper-2/60 p-2.5">
                            {changes.map((change) => (
                              <li key={change.label} className="text-[13px] leading-snug">
                                <span className="font-semibold text-ink">{change.label}:</span>{" "}
                                <span className="text-muted line-through decoration-reject/50">{change.before}</span>
                                <span className="mx-1.5 text-muted" aria-hidden>
                                  →
                                </span>
                                <span className="font-medium text-accent-strong">{change.after}</span>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardContent className="flex flex-wrap gap-x-6 gap-y-1 pt-4 text-xs text-muted">
          <span>Created: <span className="text-ink-soft">{formatDateTime(record.createdAt)}</span></span>
          <span>Last updated: <span className="text-ink-soft">{formatDateTime(record.updatedAt)}</span></span>
          <span>Submitted: <span className="text-ink-soft">{record.submittedAt ? formatDateTime(record.submittedAt) : record.status === "REOPENED" ? "Pending resubmission" : "Not submitted"}</span></span>
        </CardContent>
      </Card>

      {/* Submit dialog */}
      <Dialog open={submitOpen} onOpenChange={(open) => (!submitting ? setSubmitOpen(open) : undefined)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Submit {record.receivingNumber}?</DialogTitle>
            <DialogDescription>
              After you submit, the record is locked. Only an administrator can reopen it for edits.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-3">
            {submitError ? (
              <Alert variant="error">
                <div>
                  <p className="font-semibold">{submitError}</p>
                  {submitIssues.length > 0 ? (
                    <ul className="mt-1.5 list-disc space-y-0.5 pl-4">
                      {submitIssues.map((issue, index) => (
                        <li key={`${issue.field}-${index}`}>{issue.message}</li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              </Alert>
            ) : (
              <p className="text-sm leading-relaxed text-ink-soft">
                QCMS checks all 10 inspection parameters, the quantity totals, and the final decision before it
                accepts the record.
              </p>
            )}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setSubmitOpen(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button type="button" onClick={() => void confirmSubmit()} disabled={submitting}>
              <Send />
              {submitting ? "Submitting…" : "Confirm submit"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reopen dialog */}
      <Dialog
        open={reopenOpen}
        onOpenChange={(open) => {
          if (reopening) return;
          setReopenOpen(open);
          if (!open) setReopenError(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reopen {record.receivingNumber}</DialogTitle>
            <DialogDescription>
              Reopening lets the QC operator fix this record and submit it again. The reason is saved in the
              record history, and the record creator and QC operator are notified by email.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-2">
            <Label htmlFor="reopen-reason">Reason for reopening *</Label>
            <Textarea
              id="reopen-reason"
              rows={4}
              value={reopenReason}
              onChange={(event) => setReopenReason(event.target.value)}
              placeholder="Explain why the submitted record must be corrected."
              aria-invalid={Boolean(reopenError)}
            />
            {reopenError ? <p className="text-xs font-medium text-reject">{reopenError}</p> : null}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setReopenOpen(false)} disabled={reopening}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" onClick={() => void confirmReopen()} disabled={reopening}>
              <RotateCcw />
              {reopening ? "Reopening…" : "Reopen record"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Rollback dialog */}
      <Dialog
        open={Boolean(rollbackTarget)}
        onOpenChange={(open) => {
          if (rollbackRecord.isPending) return;
          if (!open) {
            setRollbackTarget(null);
            setRollbackError(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rollback {record.receivingNumber}</DialogTitle>
            <DialogDescription>
              {rollbackTarget
                ? `Restore the record to the version saved before the change by ${rollbackTarget.actorName} on ${formatDateTime(rollbackTarget.createdAt)}?`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-3">
            {rollbackError ? (
              <Alert variant="error">
                <span>{rollbackError}</span>
              </Alert>
            ) : null}
            <p className="text-sm leading-relaxed text-ink-soft">
              The record fields, quantities, and inspection results go back to the earlier values. The record
              status stays the same. This rollback is added to the record history.
            </p>
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setRollbackTarget(null)}
              disabled={rollbackRecord.isPending}
            >
              Cancel
            </Button>
            <Button type="button" onClick={() => void confirmRollback()} disabled={rollbackRecord.isPending}>
              <Undo2 />
              {rollbackRecord.isPending ? "Rolling back…" : "Rollback record"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <DeleteRecordsDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete ${record.receivingNumber}?`}
        description="This removes the record and its inspection results. This action cannot be undone."
        confirmLabel="Delete record"
        pending={deleteRecords.isPending}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}
