"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { deleteUser } from "@/features/users/api/users-api";
import { qcKeys } from "@/features/qc/hooks/query-keys";
import { userKeys } from "./query-keys";

export function useDeleteUser() {
  const queryClient = useQueryClient();
  return useMutation<{ deleted: true }, Error, string>({
    mutationFn: deleteUser,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: userKeys.all });
      void queryClient.invalidateQueries({ queryKey: userKeys.activeEmployees });
      void queryClient.invalidateQueries({ queryKey: qcKeys.filterOptions });
    },
  });
}
