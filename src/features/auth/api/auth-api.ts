"use client";

import { authClient } from "@/lib/auth/client";

export interface SignInInput {
  email: string;
  password: string;
  rememberMe?: boolean;
}

export interface SendVerificationEmailInput {
  email: string;
  callbackURL?: string;
}

export interface RequestPasswordResetInput {
  email: string;
  redirectTo?: string;
}

export interface ResetPasswordInput {
  newPassword: string;
  token: string;
}

export function signInWithEmail(input: SignInInput) {
  return authClient.signIn.email({
    email: input.email,
    password: input.password,
    rememberMe: input.rememberMe ?? true,
  });
}

export function signOut() {
  return authClient.signOut();
}

export function sendVerificationEmail(input: SendVerificationEmailInput) {
  return authClient.sendVerificationEmail(input);
}

export function verifyEmail(token: string) {
  return authClient.verifyEmail({
    query: { token, callbackURL: "/login?verified=1" },
  });
}

export function requestPasswordReset(input: RequestPasswordResetInput) {
  return authClient.requestPasswordReset(input);
}

export function resetPassword(input: ResetPasswordInput) {
  return authClient.resetPassword(input);
}
