"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { CheckCircle2, KeyRound } from "lucide-react";
import { useResetPassword } from "@/features/auth/hooks/use-reset-password";
import { resetPasswordSchema } from "@/schemas/auth";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AuthCardHeader, FieldError } from "./auth-cards";

interface ResetValues {
  password: string;
  confirmPassword: string;
}

export function ResetPasswordForm({ token }: { token: string }) {
  const updatePassword = useResetPassword();
  const [done, setDone] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ResetValues>({ defaultValues: { password: "", confirmPassword: "" } });

  async function onSubmit(values: ResetValues) {
    setFormError(null);
    const parsed = resetPasswordSchema.safeParse({ token, ...values });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === "password" || field === "confirmPassword") {
          setError(field, { message: issue.message });
        }
      }
      return;
    }

    try {
      const { error } = await updatePassword.mutateAsync({
        newPassword: parsed.data.password,
        token,
      });
      if (error) {
        setFormError(
          error.status === 429
            ? "Too many attempts. Wait a few minutes and try again."
            : "This reset link is invalid or has expired. Request a new one from the sign-in page.",
        );
        return;
      }
      setDone(true);
    } catch {
      setFormError("Could not reset the password. Try again.");
    }
  }

  if (done) {
    return (
      <div>
        <AuthCardHeader eyebrow="Password updated" title="Your password is set" />
        <Alert variant="success">
          <CheckCircle2 />
          <span>
            Your password was updated. You can now sign in with your email and the new password.
          </span>
        </Alert>
        <Button asChild size="lg" className="mt-5 w-full">
          <Link href="/login">
            <KeyRound />
            Go to sign in
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <div>
      <AuthCardHeader
        eyebrow="Set password"
        title="Choose a new password"
        description="Use at least 10 characters. A longer passphrase is better than a short complex word."
      />
      {formError ? (
        <Alert variant="error" className="mb-4">
          <span>{formError}</span>
        </Alert>
      ) : null}
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="password">New password</Label>
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            placeholder="At least 10 characters"
            aria-invalid={Boolean(errors.password)}
            {...register("password")}
          />
          <FieldError message={errors.password?.message} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="confirmPassword">Confirm new password</Label>
          <Input
            id="confirmPassword"
            type="password"
            autoComplete="new-password"
            placeholder="Repeat the new password"
            aria-invalid={Boolean(errors.confirmPassword)}
            {...register("confirmPassword")}
          />
          <FieldError message={errors.confirmPassword?.message} />
        </div>
        <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? "Saving…" : "Set password"}
        </Button>
      </form>
      <p className="mt-5 text-xs text-muted">
        Need a new link?{" "}
        <Link href="/forgot-password" className="font-semibold text-accent underline-offset-2 hover:underline">
          Request another reset email
        </Link>
        .
      </p>
    </div>
  );
}
