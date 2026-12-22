"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, RotateCcw, Save } from "lucide-react";
import { toast } from "sonner";
import { INSPECTION_PARAMETERS } from "@/features/qc/constants";
import type { InspectionParameter } from "@/features/qc/constants";
import { apiPut, getApiErrorMessage, getValidationIssues } from "@/lib/api/client";
import { cn } from "@/lib/utils";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface ParameterDraft {
  key: InspectionParameter["key"];
  label: string;
  hint: string;
}

function toDraft(parameters: readonly InspectionParameter[]): ParameterDraft[] {
  return parameters.map((parameter) => ({
    key: parameter.key,
    label: parameter.label,
    hint: parameter.hint,
  }));
}

function validateDraft(drafts: readonly ParameterDraft[]): string | null {
  for (const [index, draft] of drafts.entries()) {
    const length = draft.label.trim().length;
    if (length < 2) return `Parameter ${index + 1} needs a label with at least 2 characters.`;
    if (length > 80) return `Parameter ${index + 1}: use 80 characters or fewer.`;
  }

  const seen = new Map<string, number>();
  for (const [index, draft] of drafts.entries()) {
    const normalised = draft.label.trim().toLowerCase();
    const first = seen.get(normalised);
    if (first !== undefined) {
      return `Labels must be unique. Parameter ${index + 1} repeats parameter ${first + 1}.`;
    }
    seen.set(normalised, index);
  }
  return null;
}

export function InspectionParametersEditor({
  initialParameters,
}: {
  initialParameters: InspectionParameter[];
}) {
  const router = useRouter();
  const [saved, setSaved] = useState<InspectionParameter[]>(initialParameters);
  const [drafts, setDrafts] = useState<ParameterDraft[]>(() => toDraft(initialParameters));
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const dirty = JSON.stringify(drafts) !== JSON.stringify(toDraft(saved));

  function updateLabel(index: number, label: string) {
    setDrafts((current) =>
      current.map((draft, draftIndex) => (draftIndex === index ? { ...draft, label } : draft)),
    );
    if (error) setError(null);
  }

  function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= drafts.length) return;
    setDrafts((current) => {
      const next = [...current];
      const [item] = next.splice(index, 1);
      if (!item) return current;
      next.splice(target, 0, item);
      return next;
    });
    if (error) setError(null);
  }

  function resetToDefaults() {
    setDrafts(toDraft(INSPECTION_PARAMETERS));
    setError(null);
  }

  function discardChanges() {
    setDrafts(toDraft(saved));
    setError(null);
  }

  async function save() {
    setError(null);
    const validationError = validateDraft(drafts);
    if (validationError) {
      setError(validationError);
      return;
    }
    setPending(true);
    try {
      const payload = {
        parameters: drafts.map((draft) => ({ key: draft.key, label: draft.label.trim() })),
      };
      const updated = await apiPut<InspectionParameter[]>("/api/settings/inspection-parameters", payload);
      setSaved(updated);
      setDrafts(toDraft(updated));
      toast.success("Inspection parameters updated. The change is recorded in the audit log.");
      router.refresh();
    } catch (caught) {
      const issues = getValidationIssues(caught);
      setError(issues[0]?.message ?? getApiErrorMessage(caught));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="rounded-[5px] border border-line bg-paper/60 px-3 py-2.5 text-xs leading-relaxed text-ink-soft">
        Edit the labels and order of the ten inspection parameters. Existing QC records keep their results.
        The new labels and order show on the QC form, record view, print-outs, and issue notes.
      </div>

      {error ? (
        <Alert variant="error">
          <span>{error}</span>
        </Alert>
      ) : null}

      <ol className="space-y-2">
        {drafts.map((draft, index) => (
          <li
            key={draft.key}
            className="grid grid-cols-1 gap-2 rounded-[5px] border border-line bg-white p-2.5 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center sm:gap-3"
          >
            <span className="tabular flex size-6 items-center justify-center rounded-[3px] border border-line bg-paper text-[11px] font-bold text-muted">
              {String(index + 1).padStart(2, "0")}
            </span>
            <div className="min-w-0">
              <Input
                value={draft.label}
                onChange={(event) => updateLabel(index, event.target.value)}
                aria-label={`Label for ${draft.key}`}
                maxLength={80}
                placeholder="Parameter label"
                className="h-8 text-[13px] font-medium"
              />
              <p className="mt-1 truncate text-[11px] text-muted">
                {draft.hint} · key: <span className="font-mono">{draft.key}</span>
              </p>
            </div>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="size-8"
                onClick={() => move(index, -1)}
                disabled={index === 0 || pending}
                aria-label={`Move ${draft.label || "parameter"} up`}
              >
                <ArrowUp className="size-3.5" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="size-8"
                onClick={() => move(index, 1)}
                disabled={index === drafts.length - 1 || pending}
                aria-label={`Move ${draft.label || "parameter"} down`}
              >
                <ArrowDown className="size-3.5" />
              </Button>
            </div>
          </li>
        ))}
      </ol>

      <div
        className={cn(
          "flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3",
        )}
      >
        <p className="text-[11px] text-muted">
          {dirty ? "You have unsaved changes." : "Saved labels and order are in use."}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={resetToDefaults}
            disabled={pending}
          >
            <RotateCcw />
            Load defaults
          </Button>
          {dirty ? (
            <Button type="button" variant="outline" size="sm" onClick={discardChanges} disabled={pending}>
              Discard
            </Button>
          ) : null}
          <Button type="button" size="sm" onClick={() => void save()} disabled={!dirty || pending}>
            <Save />
            {pending ? "Saving…" : "Save changes"}
          </Button>
        </div>
      </div>
    </div>
  );
}
