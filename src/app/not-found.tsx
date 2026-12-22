import Link from "next/link";
import { ArrowLeft, Compass } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-paper px-4">
      <div className="w-full max-w-md rounded-card border border-ink bg-white p-8 text-center shadow-hard">
        <Compass className="mx-auto size-8 text-muted" />
        <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.16em] text-accent">404</p>
        <h1 className="mt-1 font-serif text-3xl font-semibold text-ink">Page not found</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          The page does not exist, or the record is not available to your account.
        </p>
        <Button asChild className="mt-6">
          <Link href="/dashboard">
            <ArrowLeft />
            Back to dashboard
          </Link>
        </Button>
      </div>
    </div>
  );
}
