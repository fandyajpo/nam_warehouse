import type { QueryValue } from "@/lib/api/client";

export const dashboardKeys = {
  all: ["dashboard"] as const,
  data: (params: Record<string, QueryValue>) => [...dashboardKeys.all, params] as const,
};
