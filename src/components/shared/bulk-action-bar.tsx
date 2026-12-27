"use client";

import type { ReactNode } from "react";

/** Bar above a table that shows the selected count and bulk actions. */
export function BulkActionBar({
  selectedCount,
  onClear,
  children,
}: {
  selectedCount: number;
  onClear: () => void;
  children: ReactNode;
}) {
  if (selectedCount === 0) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-accent/20 bg-accent-soft/50 px-3.5 py-2.5">
      <p className="text-[13px] font-semibold text-accent-strong">
        {selectedCount} selected
        <button
          type="button"
          onClick={onClear}
          className="ml-2 rounded-[3px] text-xs font-medium text-ink-soft underline underline-offset-2 hover:text-ink"
        >
          Clear
        </button>
      </p>
      <div className="flex flex-wrap items-center gap-1.5">{children}</div>
    </div>
  );
}
