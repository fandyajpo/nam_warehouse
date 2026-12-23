"use client";

import { useMutation } from "@tanstack/react-query";
import { verifyEmail } from "@/features/auth/api/auth-api";

export function useVerifyEmail() {
  return useMutation({
    mutationFn: async (token: string) => {
      const result = await verifyEmail(token);
      if (result.error) {
        throw new Error(result.error.message ?? "Verification failed.");
      }
      return result;
    },
  });
}
