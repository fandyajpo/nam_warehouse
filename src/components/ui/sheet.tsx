"use client";

import * as React from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { motion } from "motion/react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

const Sheet = DialogPrimitive.Root;
const SheetTrigger = DialogPrimitive.Trigger;
const SheetClose = DialogPrimitive.Close;

function SheetContent({
  className,
  children,
  side = "left",
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & { side?: "left" | "right" }) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay asChild>
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.15 }}
          className="fixed inset-0 z-[60] bg-ink/45 backdrop-blur-[2px]"
        />
      </DialogPrimitive.Overlay>
      <DialogPrimitive.Content asChild {...props}>
        <motion.aside
          initial={{ x: side === "left" ? "-100%" : "100%" }}
          animate={{ x: 0 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className={cn(
            "fixed inset-y-0 z-[60] flex w-[286px] max-w-[86vw] flex-col border-ink bg-paper shadow-hard-lg focus:outline-none",
            side === "left" ? "left-0 border-r" : "right-0 border-l",
            className,
          )}
        >
          {children}
          <DialogPrimitive.Close
            className="absolute top-3.5 right-3.5 inline-flex size-8 items-center justify-center rounded-[4px] text-ink-soft transition-colors hover:bg-paper-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
            aria-label="Close navigation"
          >
            <X className="size-4" />
          </DialogPrimitive.Close>
        </motion.aside>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

function SheetTitle({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return <DialogPrimitive.Title className={cn("text-sm font-bold", className)} {...props} />;
}

export { Sheet, SheetTrigger, SheetClose, SheetContent, SheetTitle };
