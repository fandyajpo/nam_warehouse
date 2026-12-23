"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { ArrowRight, MailCheck } from "lucide-react";
import { toast } from "sonner";
import { useSendVerificationEmail } from "@/features/auth/hooks/use-send-verification-email";
import { useSignIn } from "@/features/auth/hooks/use-sign-in";
import { loginSchema } from "@/schemas/auth";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AuthCardHeader, FieldError } from "./auth-cards";

interface LoginValues {
  email: string;
  password: string;
  rememberMe: boolean;
}

export function LoginForm({ verified = false }: { verified?: boolean }) {
  const router = useRouter();
  const signIn = useSignIn();
  const resendEmail = useSendVerificationEmail();
  const [formError, setFormError] = useState<string | null>(null);
  const [needsVerification, setNeedsVerification] = useState(false);
  const {
    register,
    handleSubmit,
    getValues,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    defaultValues: { email: "", password: "", rememberMe: true },
  });

  async function onSubmit(values: LoginValues) {
    setFormError(null);
    setNeedsVerification(false);
    const parsed = loginSchema.safeParse(values);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === "email" || field === "password") {
          setError(field, { message: issue.message });
        }
      }
      return;
    }

    const { error } = await signIn.mutateAsync({
      email: parsed.data.email,
      password: parsed.data.password,
      rememberMe: parsed.data.rememberMe ?? true,
    });

    if (error) {
      const code = error.code ?? "";
      const message = error.message ?? "";
      if (code === "EMAIL_NOT_VERIFIED" || /verify/i.test(message)) {
        setNeedsVerification(true);
        setFormError("Verify your email address before signing in.");
      } else if (code === "ACCOUNT_INACTIVE" || /inactive/i.test(message)) {
        setFormError("This account is inactive. Contact your administrator.");
      } else if (error.status === 429) {
        setFormError("Too many sign-in attempts. Wait a minute and try again.");
      } else {
        setFormError("Email or password is incorrect.");
      }
      return;
    }

    router.replace("/dashboard");
    router.refresh();
  }

  async function resendVerification() {
    const email = getValues("email").trim().toLowerCase();
    if (!email) {
      setFormError("Enter your email address first, then resend the verification email.");
      return;
    }
    try {
      await resendEmail.mutateAsync({ email, callbackURL: "/dashboard" });
      toast.success("If the account needs verification, a new email is on its way.");
    } catch {
      toast.error("Could not request a verification email. Try again.");
    }
  }

  return (
    <div>
      <AuthCardHeader
        eyebrow="Sign in"
        title="Welcome back"
        description="Sign in with your QCMS account."
      />

      {verified ? (
        <Alert variant="success" className="mb-4">
          <MailCheck />
          <span>Email verified. Sign in to continue.</span>
        </Alert>
      ) : null}

      {formError ? (
        <Alert variant={needsVerification ? "warning" : "error"} className="mb-4">
          <div>
            <p>{formError}</p>
            {needsVerification ? (
              <button
                type="button"
                onClick={() => void resendVerification()}
                disabled={resendEmail.isPending}
                className="mt-1 font-semibold underline underline-offset-2 disabled:opacity-60"
              >
                {resendEmail.isPending ? "Sending…" : "Resend verification email"}
              </button>
            ) : null}
          </div>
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

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="password">Password</Label>
            <Link
              href="/forgot-password"
              className="text-xs font-semibold text-accent underline-offset-2 hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            placeholder="••••••••••"
            aria-invalid={Boolean(errors.password)}
            {...register("password")}
          />
          <FieldError message={errors.password?.message} />
        </div>

        <label className="flex items-center gap-2 text-[13px] text-ink-soft">
          <input
            type="checkbox"
            className="size-4 rounded-[3px] border-line-strong accent-ink"
            {...register("rememberMe")}
          />
          Keep me signed in on this device
        </label>

        <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? "Signing in…" : "Sign in"}
          {!isSubmitting ? <ArrowRight /> : null}
        </Button>
      </form>

      <p className="mt-6 text-xs leading-relaxed text-muted">
        Accounts are created by a Super Admin. If you received an invitation, open the link in that
        email to set your password first.
      </p>
    </div>
  );
}
