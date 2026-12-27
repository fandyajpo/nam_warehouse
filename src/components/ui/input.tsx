import * as React from "react";
import { cn } from "@/lib/utils";

/** Shared look for text fields, number fields, date fields and select triggers. */
export const inputBaseClassName =
  "flex h-10 w-full rounded-[10px] border border-line-strong bg-white px-3 py-2 text-[15px] text-ink shadow-hard-sm transition-[border-color,box-shadow,background-color] duration-150 placeholder:text-muted hover:border-accent/50 focus-visible:border-accent focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-accent/20 disabled:cursor-not-allowed disabled:bg-paper-2 disabled:text-ink-soft disabled:opacity-80 aria-invalid:border-reject aria-invalid:ring-reject/20";

/** Small hint that keeps the placeholder text visible after the field has a value. */
export const fieldPlaceholderHintClassName =
  "pointer-events-none absolute -top-px right-2.5 z-[1] max-w-[60%] -translate-y-1/2 truncate rounded-[2px] bg-white px-1 text-[10px] font-medium leading-[14px] text-muted";

/** True when the field is editable and can show the placeholder hint. */
export function canShowPlaceholderHint(placeholder: React.ReactNode, disabled?: boolean, readOnly?: boolean): boolean {
  return Boolean(placeholder) && !disabled && !readOnly;
}

export function Input({
  className,
  placeholder,
  disabled,
  readOnly,
  type,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  const showHint = canShowPlaceholderHint(placeholder, disabled, readOnly);
  return (
    <span className="relative block w-full">
      <input
        type={type}
        placeholder={placeholder}
        disabled={disabled}
        readOnly={readOnly}
        className={cn(inputBaseClassName, showHint && "peer", className)}
        {...props}
      />
      {showHint ? (
        <span aria-hidden className={cn(fieldPlaceholderHintClassName, "hidden peer-not-placeholder-shown:block")}>
          {placeholder}
        </span>
      ) : null}
    </span>
  );
}
