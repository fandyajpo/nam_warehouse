import { apiPut } from "@/lib/api/client";
import type { InspectionParameter } from "@/features/qc/constants";
import type { UpdateInspectionParametersParsed } from "@/schemas/settings";

export function updateInspectionParameters(
  data: UpdateInspectionParametersParsed,
): Promise<InspectionParameter[]> {
  return apiPut<InspectionParameter[]>("/api/settings/inspection-parameters", data);
}
