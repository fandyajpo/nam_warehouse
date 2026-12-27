import * as React from "react";
import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[8px] border text-sm font-semibold tracking-tight transition-[background-color,color,border-color,transform,box-shadow] duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:pointer-events-none disabled:opacity-50 active:scale-[0.97] [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "border-accent bg-accent text-white shadow-hard-sm hover:border-accent-strong hover:bg-accent-strong hover:shadow-hard",
        outline: "border-accent/30 bg-white text-ink shadow-hard-sm hover:border-accent/60 hover:bg-accent-soft/60",
        secondary: "border-transparent bg-accent-soft text-accent-strong hover:bg-accent-soft/70",
        ghost: "border-transparent bg-transparent text-ink-soft hover:bg-accent-soft/50 hover:text-accent-strong",
        destructive: "border-reject bg-reject text-white shadow-hard-sm hover:bg-[#6b0d0d]",
        accent: "border-accent bg-accent text-white shadow-hard-sm hover:bg-accent-strong",
        link: "border-transparent bg-transparent px-0 text-accent underline decoration-accent/40 underline-offset-4 hover:decoration-accent",
      },
      size: {
        default: "h-9 px-3.5",
        sm: "h-8 px-3 text-xs",
        lg: "h-10 px-5",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export function Button({ className, variant, size, asChild = false, ...props }: ButtonProps) {
  const Comp = asChild ? Slot.Root : "button";
  return <Comp className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}

export { buttonVariants };
