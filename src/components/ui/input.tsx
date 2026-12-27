import * as React from "react";
import { cn } from "@/lib/utils";

/** Shared look for text fields, number fields, date fields and select triggers. */
export const inputBaseClassName =
  "flex h-10 w-full rounded-[10px] border border-line-strong bg-white px-3 py-2 text-[15px] text-ink shadow-hard-sm transition-[border-color,box-shadow,background-color] duration-150 placeholder:text-muted hover:border-accent/50 focus-visible:border-accent focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-accent/20 disabled:cursor-not-allowed disabled:bg-paper-2 disabled:text-ink-soft disabled:opacity-80 aria-invalid:border-reject aria-invalid:ring-reject/20";

export function Input({ className, type, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input type={type} className={cn(inputBaseClassName, className)} {...props} />;
}
