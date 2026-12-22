import * as React from "react";
import { cn } from "@/lib/utils";

export function Textarea({ className, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        "flex min-h-[76px] w-full rounded-[4px] border border-line-strong bg-white px-3 py-2 text-sm text-ink transition-colors placeholder:text-muted/80 focus-visible:border-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/15 disabled:cursor-not-allowed disabled:bg-paper-2 disabled:opacity-70 aria-invalid:border-reject aria-invalid:ring-reject/20",
        className,
      )}
      {...props}
    />
  );
}
