"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[ui] unexpected error", { message: error.message, digest: error.digest });
  }, [error]);

  return (
    <div className="flex min-h-dvh items-center justify-center bg-paper px-4">
      <div className="w-full max-w-md rounded-card border border-ink bg-white p-8 text-center shadow-hard">
        <AlertTriangle className="mx-auto size-8 text-rework" />
        <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.16em] text-accent">
          Something went wrong
        </p>
        <h1 className="mt-1 font-serif text-3xl font-semibold text-ink">This page could not load</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          The error was logged on the server. Try the action again. If it keeps failing, contact an
          administrator with the reference below.
        </p>
        {error.digest ? (
          <p className="mt-2 font-mono text-xs text-muted">Reference: {error.digest}</p>
        ) : null}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          <Button type="button" onClick={reset}>
            <RefreshCw />
            Try again
          </Button>
          <Button asChild variant="outline">
            <Link href="/dashboard">Back to dashboard</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
