import { Skeleton } from "@/components/ui/skeleton";

/** Loading placeholder for data tables. Shows a header row and shimmering body rows. */
export function TableSkeleton({
  rows = 6,
  columns = 6,
  firstColumnWide = true,
}: {
  rows?: number;
  columns?: number;
  firstColumnWide?: boolean;
}) {
  return (
    <div role="status" aria-label="Loading table data" className="w-full">
      <span className="sr-only">Loading…</span>
      <div className="flex items-center gap-4 border-b border-line bg-paper-2/60 px-4 py-3">
        {Array.from({ length: columns }).map((_, index) => (
          <Skeleton
            key={index}
            className={firstColumnWide && index === 0 ? "h-3 flex-[1.4]" : "h-3 flex-1"}
          />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, rowIndex) => (
        <div
          key={rowIndex}
          className="flex items-center gap-4 border-b border-line/70 px-4 py-3.5 last:border-0"
        >
          {Array.from({ length: columns }).map((_, columnIndex) => (
            <Skeleton
              key={columnIndex}
              className={firstColumnWide && columnIndex === 0 ? "h-3.5 flex-[1.4]" : "h-3.5 flex-1"}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
