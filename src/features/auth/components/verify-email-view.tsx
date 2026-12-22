"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, MailCheck, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { authClient } from "@/lib/auth/client";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AuthCardHeader } from "./auth-cards";

type VerifyState = "verifying" | "success" | "error" | "idle";

export function VerifyEmailView({ token }: { token: string | null }) {
  const [state, setState] = useState<VerifyState>(token ? "verifying" : "idle");
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    async function verify() {
      try {
        const { error } = await authClient.verifyEmail({
          query: { token: token ?? "", callbackURL: "/login?verified=1" },
        });
        if (!cancelled) setState(error ? "error" : "success");
      } catch {
        if (!cancelled) setState("error");
      }
    }
    void verify();
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function resend() {
    const trimmed = email.trim().toLowerCase();
    if (!trimmed) {
      toast.error("Enter your email address.");
      return;
    }
    setSending(true);
    try {
      await authClient.sendVerificationEmail({ email: trimmed, callbackURL: "/login?verified=1" });
      toast.success("If the account needs verification, a new email is on its way.");
    } catch {
      toast.error("Could not send the email. Try again.");
    } finally {
      setSending(false);
    }
  }

  if (state === "verifying") {
    return (
      <div>
        <AuthCardHeader eyebrow="Email verification" title="Verifying your email…" />
        <p className="text-sm text-muted">This takes a moment.</p>
      </div>
    );
  }

  if (state === "success") {
    return (
      <div>
        <AuthCardHeader eyebrow="Email verification" title="Email verified" />
        <Alert variant="success" className="mb-5">
          <CheckCircle2 />
          <span>Your email address is confirmed. Sign in to continue.</span>
        </Alert>
        <Button asChild size="lg" className="w-full">
          <Link href="/login">Go to sign in</Link>
        </Button>
      </div>
    );
  }

  return (
    <div>
      <AuthCardHeader
        eyebrow="Email verification"
        title={state === "error" ? "This link did not work" : "Verify your email"}
        description={
          state === "error"
            ? "The verification link is invalid or has expired. Request a new one below."
            : "Open the link from your verification email, or request a new one below."
        }
      />
      {state === "error" ? (
        <Alert variant="warning" className="mb-4">
          <TriangleAlert />
          <span>Verification links expire after 24 hours.</span>
        </Alert>
      ) : null}
      <div className="space-y-1.5">
        <Label htmlFor="verify-email">Account email</Label>
        <Input
          id="verify-email"
          type="email"
          autoComplete="email"
          placeholder="name@company.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
      </div>
      <Button
        type="button"
        size="lg"
        className="mt-4 w-full"
        onClick={() => void resend()}
        disabled={sending}
      >
        <MailCheck />
        {sending ? "Sending…" : "Send verification email"}
      </Button>
      <p className="mt-5 text-center text-xs text-muted">
        <Link href="/login" className="font-semibold text-accent underline-offset-2 hover:underline">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
