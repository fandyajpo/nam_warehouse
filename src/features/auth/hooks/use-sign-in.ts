"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { signInWithEmail } from "@/features/auth/api/auth-api";
import type { SignInInput } from "@/features/auth/api/auth-api";

export function useSignIn() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SignInInput) => signInWithEmail(input),
    onSuccess: (result) => {
      if (!result.error) queryClient.clear();
    },
  });
}
