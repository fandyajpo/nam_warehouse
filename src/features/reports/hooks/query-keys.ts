import type { QueryValue } from "@/lib/api/client";

export const reportKeys = {
  all: ["reports"] as const,
  data: (params: Record<string, QueryValue>) => [...reportKeys.all, params] as const,
};
