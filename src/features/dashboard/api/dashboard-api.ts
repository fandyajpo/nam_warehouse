import { apiGet, type QueryValue } from "@/lib/api/client";
import type { DashboardData } from "@/features/dashboard/server/dashboard-service";

export function fetchDashboard(params: Record<string, QueryValue>): Promise<DashboardData> {
  return apiGet<DashboardData>("/api/dashboard", params);
}
