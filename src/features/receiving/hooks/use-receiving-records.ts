"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { QueryValue } from "@/lib/api/client";
import { fetchReceivingRecords } from "@/features/receiving/api/receiving-api";
import { receivingKeys } from "./query-keys";

export function useReceivingRecords(params: Record<string, QueryValue>) {
  return useQuery({
    queryKey: receivingKeys.list(params),
    queryFn: () => fetchReceivingRecords(params),
    placeholderData: keepPreviousData,
  });
}
