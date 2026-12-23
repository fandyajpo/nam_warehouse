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
