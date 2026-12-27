import { apiGet, apiPost, apiPut } from "@/lib/api/client";
import type { InspectionParameter } from "@/features/qc/constants";
import type { EmailDeliveryEntry } from "@/features/settings/server/email-log-service";
import type { UpdateInspectionParametersParsed } from "@/schemas/settings";

export interface TestEmailResult {
  status: string;
  errorCode: string | null;
}

export function updateInspectionParameters(
  data: UpdateInspectionParametersParsed,
): Promise<InspectionParameter[]> {
  return apiPut<InspectionParameter[]>("/api/settings/inspection-parameters", data);
}

export function sendTestEmail(to: string): Promise<TestEmailResult> {
  return apiPost<TestEmailResult>("/api/settings/test-email", { to });
}

export function fetchEmailDeliveries(): Promise<EmailDeliveryEntry[]> {
  return apiGet<EmailDeliveryEntry[]>("/api/settings/email-deliveries");
}
