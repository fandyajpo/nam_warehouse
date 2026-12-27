"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { canShowPlaceholderHint, fieldPlaceholderHintClassName, inputBaseClassName } from "./input";

/**
 * Number field that accepts digits only. It is a text field, so no browser
 * spinner arrows appear. Works with react-hook-form `register` and
 * `valueAsNumber: true`.
 */
export const NumberInput = React.forwardRef<
  HTMLInputElement,
  Omit<React.InputHTMLAttributes<HTMLInputElement>, "type">
>(function NumberInput({ className, onChange, placeholder, disabled, readOnly, ...props }, ref) {
  const showHint = canShowPlaceholderHint(placeholder, disabled, readOnly);
  return (
    <span className="relative block w-full">
      <input
        ref={ref}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        placeholder={placeholder}
        disabled={disabled}
        readOnly={readOnly}
        onChange={(event) => {
          const cleaned = event.target.value.replace(/[^0-9]/g, "");
          if (cleaned !== event.target.value) {
            event.target.value = cleaned;
          }
          onChange?.(event);
        }}
        className={cn(inputBaseClassName, "tabular", showHint && "peer", className)}
        {...props}
      />
      {showHint ? (
        <span aria-hidden className={cn(fieldPlaceholderHintClassName, "hidden peer-not-placeholder-shown:block")}>
          {placeholder}
        </span>
      ) : null}
    </span>
  );
});
