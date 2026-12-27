"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { Lightbulb, X } from "lucide-react";
import type { Role } from "@/types/domain";
import { Button } from "@/components/ui/button";

const STORAGE_KEY = "qcms.first-run-tips-dismissed";
const CHANGE_EVENT = "qcms:first-run-tips";

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => window.removeEventListener(CHANGE_EVENT, onChange);
}

function getSnapshot(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== "1";
  } catch {
    return true;
  }
}

function getServerSnapshot(): boolean {
  return false;
}

export function FirstRunTips({ role }: { role: Role }) {
  const visible = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const isAdmin = role === "ADMIN" || role === "SUPER_ADMIN";

  function dismiss() {
    try {
      window.localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      // Ignore private-mode storage errors.
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }

  if (!visible) return null;

  return (
    <div className="animate-fade-up relative rounded-card border border-accent/20 bg-white p-4 shadow-hard-sm">
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss tips"
        className="absolute top-3 right-3 rounded-full p-1 text-muted hover:bg-paper-2 hover:text-ink"
      >
        <X className="size-4" />
      </button>
      <div className="flex items-start gap-3 pr-6">
        <span className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-strong">
          <Lightbulb className="size-4" />
        </span>
        <div className="min-w-0 space-y-2">
          <div>
            <p className="font-serif text-lg font-semibold text-ink">First time in QCMS?</p>
            <p className="mt-1 text-[13px] leading-relaxed text-ink-soft">
              Follow these steps. The Help button at the top of every page has the full short guide.
            </p>
          </div>
          <ol className="grid gap-2 text-[13px] leading-relaxed text-ink-soft sm:grid-cols-3">
            <li className="rounded-[5px] border border-line bg-paper/60 px-3 py-2">
              <span className="block text-[11px] font-bold uppercase tracking-[0.08em] text-accent">1 · Create</span>
              <span className="mt-1 block">
                Open a new QC record. Enter the receiving details and the inspection checks.
              </span>
            </li>
            <li className="rounded-[5px] border border-line bg-paper/60 px-3 py-2">
              <span className="block text-[11px] font-bold uppercase tracking-[0.08em] text-accent">2 · Submit</span>
              <span className="mt-1 block">
                Check the quantities and decision, then submit. Submitted records lock until an admin reopens them.
              </span>
            </li>
            <li className="rounded-[5px] border border-line bg-paper/60 px-3 py-2">
              <span className="block text-[11px] font-bold uppercase tracking-[0.08em] text-accent">3 · Review</span>
              <span className="mt-1 block">
                {isAdmin
                  ? "Use Reports for totals, suppliers, and employees. Export to Excel or PDF."
                  : "Use My records on the records list to find your work quickly."}
              </span>
            </li>
          </ol>
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild size="sm">
              <Link href="/receiving/new">Create a record</Link>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => window.dispatchEvent(new Event("qcms:open-help"))}
            >
              Open the help guide
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={dismiss}>
              Got it
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
