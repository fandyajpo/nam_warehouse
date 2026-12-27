"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { importReceivingRecords } from "@/features/receiving/api/receiving-api";
import type { ImportReceivingRecordsResult } from "@/features/receiving/api/receiving-api";
import { dashboardKeys } from "@/features/dashboard/hooks/query-keys";
import { reportKeys } from "@/features/reports/hooks/query-keys";
import { qcKeys } from "@/features/qc/hooks/query-keys";
import { receivingKeys } from "./query-keys";

export function useImportRecords() {
  const queryClient = useQueryClient();
  return useMutation<ImportReceivingRecordsResult, Error, string>({
    mutationFn: importReceivingRecords,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: receivingKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      void queryClient.invalidateQueries({ queryKey: reportKeys.all });
      void queryClient.invalidateQueries({ queryKey: qcKeys.filterOptions });
    },
  });
}
