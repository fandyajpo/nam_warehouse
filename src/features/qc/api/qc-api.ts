import { apiGet } from "@/lib/api/client";
import type { FilterOptions } from "@/features/qc/server/qc-service";

export function fetchFilterOptions(): Promise<FilterOptions> {
  return apiGet<FilterOptions>("/api/receiving/filter-options");
}
