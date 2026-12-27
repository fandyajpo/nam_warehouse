"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { bulkSetUserActive } from "@/features/users/api/users-api";
import { qcKeys } from "@/features/qc/hooks/query-keys";
import { userKeys } from "./query-keys";

export interface BulkSetUserActiveVariables {
  ids: string[];
  isActive: boolean;
}

export function useBulkSetUserActive() {
  const queryClient = useQueryClient();
  return useMutation<{ updated: number; skipped: number }, Error, BulkSetUserActiveVariables>({
    mutationFn: bulkSetUserActive,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: userKeys.all });
      void queryClient.invalidateQueries({ queryKey: userKeys.activeEmployees });
      void queryClient.invalidateQueries({ queryKey: qcKeys.filterOptions });
    },
  });
}
