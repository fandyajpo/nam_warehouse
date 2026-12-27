"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { inviteUser } from "@/features/users/api/users-api";
import type { InviteUserResult } from "@/features/users/api/users-api";
import { qcKeys } from "@/features/qc/hooks/query-keys";
import type { CreateUserInput } from "@/schemas/user";
import { userKeys } from "./query-keys";

export function useInviteUser() {
  const queryClient = useQueryClient();
  return useMutation<InviteUserResult, Error, CreateUserInput>({
    mutationFn: inviteUser,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: userKeys.all });
      void queryClient.invalidateQueries({ queryKey: userKeys.activeEmployees });
      void queryClient.invalidateQueries({ queryKey: qcKeys.filterOptions });
      void queryClient.invalidateQueries({ queryKey: userKeys.emailDeliveries });
    },
  });
}
