import type { QueryValue } from "@/lib/api/client";

export const userKeys = {
  all: ["users"] as const,
  lists: () => [...userKeys.all, "list"] as const,
  list: (params: Record<string, QueryValue>) => [...userKeys.lists(), params] as const,
  activeEmployees: ["employees", "active"] as const,
  emailDeliveries: ["settings", "email-deliveries"] as const,
};
