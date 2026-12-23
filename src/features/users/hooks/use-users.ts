"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { QueryValue } from "@/lib/api/client";
import { fetchUsers } from "@/features/users/api/users-api";
import { userKeys } from "./query-keys";

export function useUsers(params: Record<string, QueryValue>) {
  return useQuery({
    queryKey: userKeys.list(params),
    queryFn: () => fetchUsers(params),
    placeholderData: keepPreviousData,
  });
}
