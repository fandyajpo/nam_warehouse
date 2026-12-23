"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { QueryValue } from "@/lib/api/client";
import { fetchReport } from "@/features/reports/api/reports-api";
import { reportKeys } from "./query-keys";

export function useReport(params: Record<string, QueryValue>) {
  return useQuery({
    queryKey: reportKeys.data(params),
    queryFn: () => fetchReport(params),
    placeholderData: keepPreviousData,
  });
}
