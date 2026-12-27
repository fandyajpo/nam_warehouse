"use client";

import { AnimatePresence, motion } from "motion/react";
import { TriangleAlert, Wifi, WifiOff } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useConnectionStatus, type ConnectionStatus } from "@/hooks/use-connection-status";
import { cn } from "@/lib/utils";

const META: Record<ConnectionStatus, { label: string; hint: string; icon: LucideIcon; className: string }> = {
  good: {
    label: "Online",
    hint: "Your connection is good.",
    icon: Wifi,
    className: "bg-pass-soft text-pass",
  },
  bad: {
    label: "Slow connection",
    hint: "Your connection is slow. Saving may take longer.",
    icon: TriangleAlert,
    className: "bg-rework-soft text-rework",
  },
  offline: {
    label: "Offline",
    hint: "You are offline. Connect to the internet to load and save records.",
    icon: WifiOff,
    className: "bg-reject-soft text-reject",
  },
};

export function ConnectionStatusPill({ className }: { className?: string }) {
  const status = useConnectionStatus();
  const meta = META[status];
  const Icon = meta.icon;
  return (
    <motion.span
      layout
      role="status"
      aria-live="polite"
      title={meta.hint}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-semibold",
        meta.className,
        className,
      )}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={status}
          layout
          initial={{ opacity: 0, y: -6, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 6, scale: 0.9 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="inline-flex items-center gap-1.5"
        >
          <span
            className={cn(
              "size-1.5 rounded-full",
              status === "good" ? "bg-pass" : status === "bad" ? "bg-rework" : "bg-reject",
            )}
            aria-hidden
          />
          <Icon className="size-3.5" aria-hidden />
          <span className="hidden sm:inline">{meta.label}</span>
          <span className="sr-only sm:hidden">{meta.label}</span>
        </motion.span>
      </AnimatePresence>
    </motion.span>
  );
}
