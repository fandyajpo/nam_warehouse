"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { updateUser } from "@/features/users/api/users-api";
import type { PublicUser } from "@/features/users/server/user-service";
import { qcKeys } from "@/features/qc/hooks/query-keys";
import type { UpdateUserInput } from "@/schemas/user";
import { userKeys } from "./query-keys";

export interface UpdateUserVariables {
  id: string;
  data: UpdateUserInput;
}

export function useUpdateUser() {
  const queryClient = useQueryClient();
  return useMutation<PublicUser, Error, UpdateUserVariables>({
    mutationFn: updateUser,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: userKeys.all });
      void queryClient.invalidateQueries({ queryKey: userKeys.activeEmployees });
      void queryClient.invalidateQueries({ queryKey: qcKeys.filterOptions });
    },
  });
}
