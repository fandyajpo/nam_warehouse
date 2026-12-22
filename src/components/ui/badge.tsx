import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 whitespace-nowrap rounded-[3px] border px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-[0.07em] leading-none",
  {
    variants: {
      tone: {
        neutral: "border-line-strong bg-paper text-ink-soft",
        outline: "border-line-strong bg-white text-ink-soft",
        pass: "border-pass/30 bg-pass-soft text-accent-strong",
        partial: "border-[#5eead4] bg-[#f0fdfa] text-[#115e59]",
        hold: "border-rework/30 bg-rework-soft text-[#92400e]",
        reject: "border-reject/30 bg-reject-soft text-[#991b1b]",
        draft: "border-line-strong bg-paper-2 text-ink-soft",
        submitted: "border-info/25 bg-info-soft text-[#1e40af]",
        reopened: "border-rework/30 bg-rework-soft text-[#92400e]",
        accent: "border-accent/30 bg-accent-soft text-accent-strong",
        ink: "border-ink bg-ink text-paper",
      },
    },
    defaultVariants: {
      tone: "neutral",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, tone, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}
