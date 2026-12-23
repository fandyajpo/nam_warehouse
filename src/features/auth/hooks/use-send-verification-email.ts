"use client";

import { useMutation } from "@tanstack/react-query";
import { sendVerificationEmail } from "@/features/auth/api/auth-api";
import type { SendVerificationEmailInput } from "@/features/auth/api/auth-api";

export function useSendVerificationEmail() {
  return useMutation({
    mutationFn: (input: SendVerificationEmailInput) => sendVerificationEmail(input),
  });
}
