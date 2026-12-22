import * as React from "react";
import { cn } from "@/lib/utils";

export function Input({ className, type, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      type={type}
      className={cn(
        "flex h-9 w-full rounded-[4px] border border-line-strong bg-white px-3 py-1.5 text-sm text-ink shadow-[inset_0_1px_0_rgba(28,25,23,0.03)] transition-colors placeholder:text-muted/80 focus-visible:border-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/15 disabled:cursor-not-allowed disabled:bg-paper-2 disabled:opacity-70 aria-invalid:border-reject aria-invalid:ring-reject/20",
        className,
      )}
      {...props}
    />
  );
}
