"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createReceivingRecord } from "@/features/receiving/api/receiving-api";
import { dashboardKeys } from "@/features/dashboard/hooks/query-keys";
import { qcKeys } from "@/features/qc/hooks/query-keys";
import { reportKeys } from "@/features/reports/hooks/query-keys";
import type { ReceivingRecordDetail } from "@/features/qc/server/qc-service";
import type { ReceivingRecordParsed } from "@/schemas/qc";
import { receivingKeys } from "./query-keys";

export function useCreateReceivingRecord() {
  const queryClient = useQueryClient();
  return useMutation<ReceivingRecordDetail, Error, ReceivingRecordParsed>({
    mutationFn: createReceivingRecord,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: receivingKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      void queryClient.invalidateQueries({ queryKey: reportKeys.all });
      void queryClient.invalidateQueries({ queryKey: qcKeys.filterOptions });
    },
  });
}
