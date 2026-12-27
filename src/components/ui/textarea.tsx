import * as React from "react";
import { cn } from "@/lib/utils";
import { inputBaseClassName } from "./input";

export function Textarea({ className, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(inputBaseClassName, "h-auto min-h-[84px] resize-y py-2.5 leading-relaxed", className)}
      {...props}
    />
  );
}
