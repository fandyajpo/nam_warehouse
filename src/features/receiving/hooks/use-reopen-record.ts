"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { reopenReceivingRecord } from "@/features/receiving/api/receiving-api";
import { dashboardKeys } from "@/features/dashboard/hooks/query-keys";
import { reportKeys } from "@/features/reports/hooks/query-keys";
import type { ReceivingRecordDetail } from "@/features/qc/server/qc-service";
import { receivingKeys } from "./query-keys";

export interface ReopenRecordVariables {
  id: string;
  reason: string;
}

export function useReopenRecord() {
  const queryClient = useQueryClient();
  return useMutation<ReceivingRecordDetail, Error, ReopenRecordVariables>({
    mutationFn: reopenReceivingRecord,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: receivingKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      void queryClient.invalidateQueries({ queryKey: reportKeys.all });
    },
  });
}
