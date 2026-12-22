"use client";

import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api/client";
import type { FilterOptions } from "@/features/qc/server/qc-service";

export const FILTER_OPTIONS_QUERY_KEY = ["receiving", "filter-options"] as const;

export function useFilterOptions() {
  return useQuery({
    queryKey: FILTER_OPTIONS_QUERY_KEY,
    queryFn: () => apiGet<FilterOptions>("/api/receiving/filter-options"),
    staleTime: 60_000,
  });
}
