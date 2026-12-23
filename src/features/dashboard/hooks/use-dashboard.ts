"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { QueryValue } from "@/lib/api/client";
import { fetchDashboard } from "@/features/dashboard/api/dashboard-api";
import { dashboardKeys } from "./query-keys";

export function useDashboard(params: Record<string, QueryValue>) {
  return useQuery({
    queryKey: dashboardKeys.data(params),
    queryFn: () => fetchDashboard(params),
    placeholderData: keepPreviousData,
  });
}
