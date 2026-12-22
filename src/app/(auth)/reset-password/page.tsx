import type { Metadata } from "next";
import Link from "next/link";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { AuthCardHeader } from "@/features/auth/components/auth-cards";
import { ResetPasswordForm } from "@/features/auth/components/reset-password-form";

export const metadata: Metadata = { title: "Reset password" };

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const raw = params.token;
  const token = typeof raw === "string" ? raw : undefined;

  if (!token) {
    return (
      <div>
        <AuthCardHeader
          eyebrow="Invalid link"
          title="This reset link is incomplete"
          description="The link is missing its token. Request a new password reset email."
        />
        <Alert variant="warning" className="mb-4">
          <AlertDescription>Reset links expire after 24 hours and can be used only once.</AlertDescription>
        </Alert>
        <Button asChild className="w-full">
          <Link href="/forgot-password">Request a new link</Link>
        </Button>
      </div>
    );
  }

  return <ResetPasswordForm token={token} />;
}
