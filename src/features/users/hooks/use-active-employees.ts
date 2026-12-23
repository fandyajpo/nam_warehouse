"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchActiveEmployees } from "@/features/users/api/users-api";
import { userKeys } from "./query-keys";

export function useActiveEmployees(enabled = true) {
  return useQuery({
    queryKey: userKeys.activeEmployees,
    queryFn: fetchActiveEmployees,
    enabled,
    staleTime: 60_000,
  });
}
