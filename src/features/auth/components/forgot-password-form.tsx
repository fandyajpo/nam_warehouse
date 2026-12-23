"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { ArrowLeft, MailCheck } from "lucide-react";
import { useRequestPasswordReset } from "@/features/auth/hooks/use-request-password-reset";
import { forgotPasswordSchema } from "@/schemas/auth";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AuthCardHeader, FieldError } from "./auth-cards";

interface ForgotValues {
  email: string;
}

export function ForgotPasswordForm() {
  const requestReset = useRequestPasswordReset();
  const [sent, setSent] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ForgotValues>({ defaultValues: { email: "" } });

  async function onSubmit(values: ForgotValues) {
    setFormError(null);
    const parsed = forgotPasswordSchema.safeParse(values);
    if (!parsed.success) {
      setError("email", { message: parsed.error.issues[0]?.message ?? "Enter a valid email." });
      return;
    }
    try {
      const { error } = await requestReset.mutateAsync({
        email: parsed.data.email,
        redirectTo: "/login",
      });
      if (error && error.status === 429) {
        setFormError("Too many requests. Wait a few minutes and try again.");
        return;
      }
    } catch {
      setFormError("Could not send the request. Try again.");
      return;
    }
    setSent(true);
  }

  if (sent) {
    return (
      <div>
        <AuthCardHeader eyebrow="Password reset" title="Check your email" />
        <Alert variant="success">
          <MailCheck />
          <span>
            If an active account exists for that email, a password reset link is on its way. The link
            expires in 24 hours.
          </span>
        </Alert>
        <Button asChild variant="outline" className="mt-5 w-full">
          <Link href="/login">
            <ArrowLeft />
            Back to sign in
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <div>
      <AuthCardHeader
        eyebrow="Password reset"
        title="Forgot your password?"
        description="Enter your account email. We will send a secure link to set a new password."
      />
      {formError ? (
        <Alert variant="error" className="mb-4">
          <span>{formError}</span>
        </Alert>
      ) : null}
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="name@company.com"
            aria-invalid={Boolean(errors.email)}
            {...register("email")}
          />
          <FieldError message={errors.email?.message} />
        </div>
        <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? "Sending…" : "Send reset link"}
        </Button>
      </form>
      <Link
        href="/login"
        className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-ink-soft underline-offset-2 hover:underline"
      >
        <ArrowLeft className="size-3.5" />
        Back to sign in
      </Link>
    </div>
  );
}
