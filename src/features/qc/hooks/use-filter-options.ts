"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchFilterOptions } from "@/features/qc/api/qc-api";
import { qcKeys } from "./query-keys";

export function useFilterOptions() {
  return useQuery({
    queryKey: qcKeys.filterOptions,
    queryFn: fetchFilterOptions,
    staleTime: 60_000,
  });
}
