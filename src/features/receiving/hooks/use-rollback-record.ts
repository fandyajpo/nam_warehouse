"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { rollbackReceivingRecord } from "@/features/receiving/api/receiving-api";
import { dashboardKeys } from "@/features/dashboard/hooks/query-keys";
import { reportKeys } from "@/features/reports/hooks/query-keys";
import type { ReceivingRecordDetail } from "@/features/qc/server/qc-service";
import { receivingKeys } from "./query-keys";

export interface RollbackRecordVariables {
  id: string;
  auditId: string;
}

export function useRollbackRecord() {
  const queryClient = useQueryClient();
  return useMutation<ReceivingRecordDetail, Error, RollbackRecordVariables>({
    mutationFn: rollbackReceivingRecord,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: receivingKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      void queryClient.invalidateQueries({ queryKey: reportKeys.all });
    },
  });
}
