"use client";

import { useMutation } from "@tanstack/react-query";
import { requestPasswordReset } from "@/features/auth/api/auth-api";
import type { RequestPasswordResetInput } from "@/features/auth/api/auth-api";

export function useRequestPasswordReset() {
  return useMutation({
    mutationFn: (input: RequestPasswordResetInput) => requestPasswordReset(input),
  });
}
