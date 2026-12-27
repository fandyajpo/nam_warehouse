"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { resetUserPassword } from "@/features/users/api/users-api";
import type { ResetUserPasswordResult } from "@/features/users/api/users-api";
import { qcKeys } from "@/features/qc/hooks/query-keys";
import { userKeys } from "./query-keys";

export function useResetUserPassword() {
  const queryClient = useQueryClient();
  return useMutation<ResetUserPasswordResult, Error, string>({
    mutationFn: resetUserPassword,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: userKeys.all });
      void queryClient.invalidateQueries({ queryKey: userKeys.activeEmployees });
      void queryClient.invalidateQueries({ queryKey: qcKeys.filterOptions });
      void queryClient.invalidateQueries({ queryKey: userKeys.emailDeliveries });
    },
  });
}
