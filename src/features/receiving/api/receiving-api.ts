import { apiGet, apiPatch, apiPost, type QueryValue } from "@/lib/api/client";
import type { PagedRecords, ReceivingRecordDetail } from "@/features/qc/server/qc-service";
import type { ReceivingRecordParsed } from "@/schemas/qc";

export function fetchReceivingRecords(params: Record<string, QueryValue>): Promise<PagedRecords> {
  return apiGet<PagedRecords>("/api/receiving", params);
}

export function createReceivingRecord(data: ReceivingRecordParsed): Promise<ReceivingRecordDetail> {
  return apiPost<ReceivingRecordDetail>("/api/receiving", data);
}

export function updateReceivingRecord(input: {
  id: string;
  data: ReceivingRecordParsed;
}): Promise<ReceivingRecordDetail> {
  return apiPatch<ReceivingRecordDetail>(`/api/receiving/${input.id}`, input.data);
}

export function submitReceivingRecord(id: string): Promise<ReceivingRecordDetail> {
  return apiPost<ReceivingRecordDetail>(`/api/receiving/${id}/submit`);
}

export function reopenReceivingRecord(input: {
  id: string;
  reason: string;
}): Promise<ReceivingRecordDetail> {
  return apiPost<ReceivingRecordDetail>(`/api/receiving/${input.id}/reopen`, {
    reason: input.reason,
  });
}

export function deleteReceivingRecords(ids: string[]): Promise<{ deleted: number }> {
  return apiPost<{ deleted: number }>("/api/receiving/bulk-delete", { ids });
}

export interface ImportReceivingRecordsResult {
  total: number;
  created: number;
  skipped: number;
  failed: number;
  errors: Array<{ line: number; message: string }>;
  skippedRows: Array<{ line: number; message: string }>;
}

export function importReceivingRecords(csv: string): Promise<ImportReceivingRecordsResult> {
  return apiPost<ImportReceivingRecordsResult>("/api/receiving/import", { csv });
}

export function rollbackReceivingRecord(input: {
  id: string;
  auditId: string;
}): Promise<ReceivingRecordDetail> {
  return apiPost<ReceivingRecordDetail>(`/api/receiving/${input.id}/rollback`, {
    auditId: input.auditId,
  });
}
