"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { signOut } from "@/features/auth/api/auth-api";

export function useSignOut() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => signOut(),
    onSuccess: () => {
      queryClient.clear();
    },
  });
}
