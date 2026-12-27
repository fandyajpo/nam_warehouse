import * as React from "react";
import { cn } from "@/lib/utils";
import { canShowPlaceholderHint, fieldPlaceholderHintClassName, inputBaseClassName } from "./input";

export function Textarea({
  className,
  placeholder,
  disabled,
  readOnly,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const showHint = canShowPlaceholderHint(placeholder, disabled, readOnly);
  return (
    <span className="relative block w-full">
      <textarea
        placeholder={placeholder}
        disabled={disabled}
        readOnly={readOnly}
        className={cn(
          inputBaseClassName,
          "h-auto min-h-[84px] resize-y py-2.5 leading-relaxed",
          showHint && "peer",
          className,
        )}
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
