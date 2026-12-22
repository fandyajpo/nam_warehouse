import type { Metadata } from "next";
import { VerifyEmailView } from "@/features/auth/components/verify-email-view";

export const metadata: Metadata = { title: "Verify email" };

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const raw = params.token;
  const token = typeof raw === "string" && raw.length > 0 ? raw : null;
  return <VerifyEmailView token={token} />;
}
