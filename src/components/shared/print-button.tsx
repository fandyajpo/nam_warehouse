"use client";

import { Printer, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PrintButton({ backHref, backLabel = "Back" }: { backHref?: string; backLabel?: string }) {
  return (
    <div className="flex items-center gap-2">
      {backHref ? (
        <Button asChild variant="outline" size="sm">
          <a href={backHref}>
            <ArrowLeft />
            {backLabel}
          </a>
        </Button>
      ) : null}
      <Button type="button" size="sm" onClick={() => window.print()}>
        <Printer />
        Print
      </Button>
    </div>
  );
}
