import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const alertVariants = cva(
  "animate-fade-up relative flex w-full gap-2.5 rounded-[10px] border px-3.5 py-3 text-[13px] leading-relaxed shadow-hard-sm [&>svg]:mt-0.5 [&>svg]:size-4 [&>svg]:shrink-0",
  {
    variants: {
      variant: {
        info: "border-info/25 bg-info-soft text-[#1e3a8a]",
        warning: "border-rework/30 bg-rework-soft text-[#78350f]",
        error: "border-reject/30 bg-reject-soft text-[#7f1d1d]",
        success: "border-pass/30 bg-pass-soft text-accent-strong",
        neutral: "border-line bg-white text-ink-soft",
      },
    },
    defaultVariants: {
      variant: "info",
    },
  },
);

export interface AlertProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof alertVariants> {}

export function Alert({ className, variant, ...props }: AlertProps) {
  return <div role="alert" className={cn(alertVariants({ variant }), className)} {...props} />;
}

export function AlertDescription({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn("text-[13px] leading-relaxed", className)} {...props} />;
}
