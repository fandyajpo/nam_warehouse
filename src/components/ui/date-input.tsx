"use client";

import * as React from "react";
import { Popover } from "radix-ui";
import { AnimatePresence, motion } from "motion/react";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { fieldPlaceholderHintClassName, inputBaseClassName } from "./input";

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

function toDate(value: string | undefined): Date | null {
  if (!value) return null;
  const date = parseISO(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function dateKey(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

/**
 * Custom date field: a styled trigger with a calendar popover.
 * `value` and `onChange` use the YYYY-MM-DD format (or an empty string).
 */
export function DateInput({
  id,
  value,
  onChange,
  min,
  max,
  placeholder = "Pick a date",
  disabled,
  className,
  "aria-invalid": ariaInvalid,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  min?: string | undefined;
  max?: string | undefined;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  "aria-invalid"?: boolean;
}) {
  const selected = toDate(value);
  const [open, setOpen] = React.useState(false);
  const [month, setMonth] = React.useState<Date>(() => selected ?? new Date());

  const days = eachDayOfInterval({
    start: startOfWeek(startOfMonth(month), { weekStartsOn: 1 }),
    end: endOfWeek(endOfMonth(month), { weekStartsOn: 1 }),
  });
  const today = new Date();

  function isOutOfRange(day: Date): boolean {
    const key = dateKey(day);
    if (min && key < min) return true;
    if (max && key > max) return true;
    return false;
  }

  function choose(day: Date) {
    onChange(dateKey(day));
    setOpen(false);
  }

  const atMinMonth = Boolean(min && format(startOfMonth(month), "yyyy-MM") <= min.slice(0, 7));
  const atMaxMonth = Boolean(max && format(startOfMonth(month), "yyyy-MM") >= max.slice(0, 7));

  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        if (next) setMonth(selected ?? new Date());
        setOpen(next);
      }}
    >
      <Popover.Trigger asChild>
        <button
          type="button"
          id={id}
          disabled={disabled}
          data-invalid={ariaInvalid ? "true" : undefined}
          className={cn(
            inputBaseClassName,
            "relative items-center justify-between gap-2 text-left font-normal data-[invalid]:border-reject",
            !selected && "text-muted",
            className,
          )}
        >
          <span className="truncate">{selected ? format(selected, "d MMM yyyy") : placeholder}</span>
          <CalendarIcon className="size-4 shrink-0 text-accent" aria-hidden />
          {selected && placeholder && !disabled ? (
            <span aria-hidden className={fieldPlaceholderHintClassName}>
              {placeholder}
            </span>
          ) : null}
        </button>
      </Popover.Trigger>
      <AnimatePresence>
        {open ? (
          <Popover.Portal key="date-portal" forceMount>
            <Popover.Content asChild forceMount align="start" sideOffset={6} collisionPadding={12}>
              <motion.div
                initial={{ opacity: 0, y: -4, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.97 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className="z-[80] w-[300px] rounded-[14px] border border-line bg-white p-3 text-ink shadow-hard-lg focus:outline-none"
              >
          <div className="mb-2 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setMonth((current) => subMonths(current, 1))}
              disabled={atMinMonth}
              aria-label="Previous month"
              className="inline-flex size-8 items-center justify-center rounded-[8px] border border-line bg-white text-ink-soft transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-accent disabled:pointer-events-none disabled:opacity-40"
            >
              <ChevronLeft className="size-4" />
            </button>
            <p className="text-sm font-bold text-ink">{format(month, "MMMM yyyy")}</p>
            <button
              type="button"
              onClick={() => setMonth((current) => addMonths(current, 1))}
              disabled={atMaxMonth}
              aria-label="Next month"
              className="inline-flex size-8 items-center justify-center rounded-[8px] border border-line bg-white text-ink-soft transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-accent disabled:pointer-events-none disabled:opacity-40"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-0.5 text-center">
            {WEEKDAYS.map((day) => (
              <span
                key={day}
                className="py-1 text-[10px] font-bold uppercase tracking-[0.08em] text-muted"
              >
                {day}
              </span>
            ))}
            {days.map((day) => {
              const isSelected = selected ? isSameDay(day, selected) : false;
              const isToday = isSameDay(day, today);
              const inMonth = isSameMonth(day, month);
              const outOfRange = isOutOfRange(day);
              return (
                <button
                  key={dateKey(day)}
                  type="button"
                  onClick={() => choose(day)}
                  disabled={outOfRange}
                  aria-pressed={isSelected}
                  aria-label={format(day, "EEEE, d MMMM yyyy")}
                  className={cn(
                    "tabular inline-flex h-8 items-center justify-center rounded-[8px] text-[13px] font-medium transition-colors",
                    inMonth ? "text-ink" : "text-muted/60",
                    !isSelected && !outOfRange && "hover:bg-accent-soft hover:text-accent-strong",
                    isToday && !isSelected && "border border-accent/40 font-bold text-accent",
                    isSelected && "bg-accent font-bold text-white shadow-hard-sm",
                    outOfRange && "pointer-events-none opacity-30",
                  )}
                >
                  {format(day, "d")}
                </button>
              );
            })}
          </div>

          <div className="mt-2 flex items-center justify-between gap-2 border-t border-line pt-2">
            <button
              type="button"
              onClick={() => {
                if (!isOutOfRange(today)) choose(today);
              }}
              className="rounded-[8px] px-2 py-1 text-xs font-semibold text-accent transition-colors hover:bg-accent-soft"
            >
              Today
            </button>
            {value ? (
              <button
                type="button"
                onClick={() => {
                  onChange("");
                  setOpen(false);
                }}
                className="rounded-[8px] px-2 py-1 text-xs font-semibold text-muted transition-colors hover:bg-paper-2 hover:text-ink"
              >
                Clear
              </button>
            ) : null}
          </div>
              </motion.div>
            </Popover.Content>
          </Popover.Portal>
        ) : null}
      </AnimatePresence>
    </Popover.Root>
  );
}
