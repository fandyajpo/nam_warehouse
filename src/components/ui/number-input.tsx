"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { inputBaseClassName } from "./input";

/**
 * Number field that accepts digits only. It is a text field, so no browser
 * spinner arrows appear. Works with react-hook-form `register` and
 * `valueAsNumber: true`.
 */
export const NumberInput = React.forwardRef<
  HTMLInputElement,
  Omit<React.InputHTMLAttributes<HTMLInputElement>, "type">
>(function NumberInput({ className, onChange, ...props }, ref) {
  return (
    <input
      ref={ref}
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      autoComplete="off"
      onChange={(event) => {
        const cleaned = event.target.value.replace(/[^0-9]/g, "");
        if (cleaned !== event.target.value) {
          event.target.value = cleaned;
        }
        onChange?.(event);
      }}
      className={cn(inputBaseClassName, "tabular", className)}
      {...props}
    />
  );
});
