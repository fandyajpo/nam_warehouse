import type { QueryValue } from "@/lib/api/client";

export const receivingKeys = {
  all: ["receiving"] as const,
  lists: () => [...receivingKeys.all, "list"] as const,
  list: (params: Record<string, QueryValue>) => [...receivingKeys.lists(), params] as const,
};
