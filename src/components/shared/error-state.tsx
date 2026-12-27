"use client";

import { AlertCircle, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Error panel with a retry action. Used when a data request fails. */
export function ErrorState({
  title = "Could not load this data",
  message,
  onRetry,
  retrying = false,
}: {
  title?: string;
  message: string;
  onRetry: () => void;
  retrying?: boolean;
}) {
  return (
    <div
      role="alert"
      className="animate-fade-up flex flex-col items-center justify-center gap-2 rounded-card border border-reject/20 bg-reject-soft/60 px-4 py-10 text-center"
    >
      <span className="mb-1 flex size-11 items-center justify-center rounded-full bg-white text-reject shadow-hard-sm">
        <AlertCircle className="size-5" aria-hidden />
      </span>
      <p className="text-sm font-semibold text-ink">{title}</p>
      <p className="max-w-md text-xs leading-relaxed text-ink-soft">{message}</p>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="mt-2 bg-white"
        onClick={onRetry}
        disabled={retrying}
      >
        <RotateCw className={retrying ? "animate-spin" : undefined} />
        {retrying ? "Retrying…" : "Try again"}
      </Button>
    </div>
  );
}
