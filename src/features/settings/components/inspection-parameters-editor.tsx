"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, RotateCcw, Save } from "lucide-react";
import { toast } from "sonner";
import { INSPECTION_PARAMETERS } from "@/features/qc/constants";
import type { InspectionParameter } from "@/features/qc/constants";
import { useUpdateInspectionParameters } from "@/features/settings/hooks/use-update-inspection-parameters";
import { getApiErrorMessage, getValidationIssues } from "@/lib/api/client";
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

function SortableParameterRow({
  draft,
  index,
  disabled,
  onChange,
}: {
  draft: ParameterDraft;
  index: number;
  disabled: boolean;
  onChange: (label: string) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: draft.key, disabled });

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "grid grid-cols-[auto_auto_minmax(0,1fr)] items-center gap-2 rounded-[5px] border border-line bg-white p-2.5 sm:gap-3",
        isDragging && "relative z-10 border-ink shadow-hard-sm",
      )}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        disabled={disabled}
        aria-label={`Drag to reorder ${draft.label || "parameter"}`}
        className={cn(
          "flex size-7 touch-none items-center justify-center rounded-[3px] text-muted transition-colors hover:bg-paper-2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink",
          disabled ? "cursor-not-allowed opacity-50" : "cursor-grab active:cursor-grabbing",
        )}
      >
        <GripVertical className="size-4" />
      </button>
      <span className="tabular flex size-6 items-center justify-center rounded-[3px] border border-line bg-paper text-[11px] font-bold text-muted">
        {String(index + 1).padStart(2, "0")}
      </span>
      <div className="min-w-0">
        <Input
          value={draft.label}
          onChange={(event) => onChange(event.target.value)}
          aria-label={`Label for ${draft.key}`}
          maxLength={80}
          placeholder="Parameter label"
          className="h-8 text-[13px] font-medium"
        />
        <p className="mt-1 truncate text-[11px] text-muted">
          {draft.hint} · key: <span className="font-mono">{draft.key}</span>
        </p>
      </div>
    </li>
  );
}

export function InspectionParametersEditor({
  initialParameters,
}: {
  initialParameters: InspectionParameter[];
}) {
  const router = useRouter();
  const updateParameters = useUpdateInspectionParameters();
  const [saved, setSaved] = useState<InspectionParameter[]>(initialParameters);
  const [drafts, setDrafts] = useState<ParameterDraft[]>(() => toDraft(initialParameters));
  const [error, setError] = useState<string | null>(null);
  const pending = updateParameters.isPending;

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const dirty = JSON.stringify(drafts) !== JSON.stringify(toDraft(saved));

  function updateLabel(index: number, label: string) {
    setDrafts((current) =>
      current.map((draft, draftIndex) => (draftIndex === index ? { ...draft, label } : draft)),
    );
    if (error) setError(null);
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (error) setError(null);
    if (!over || active.id === over.id) return;
    setDrafts((current) => {
      const fromIndex = current.findIndex((draft) => draft.key === active.id);
      const toIndex = current.findIndex((draft) => draft.key === over.id);
      if (fromIndex === -1 || toIndex === -1) return current;
      return arrayMove(current, fromIndex, toIndex);
    });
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
    try {
      const payload = {
        parameters: drafts.map((draft) => ({ key: draft.key, label: draft.label.trim() })),
      };
      const updated = await updateParameters.mutateAsync(payload);
      setSaved(updated);
      setDrafts(toDraft(updated));
      toast.success("Inspection parameters updated. The change is recorded in the audit log.");
      router.refresh();
    } catch (caught) {
      const issues = getValidationIssues(caught);
      setError(issues[0]?.message ?? getApiErrorMessage(caught));
    }
  }

  return (
    <div className="space-y-3">
      <div className="rounded-[5px] border border-line bg-paper/60 px-3 py-2.5 text-xs leading-relaxed text-ink-soft">
        Edit the labels and order of the ten inspection parameters. Drag the handle to change the
        order, or focus the handle and press Space, then use the arrow keys. Existing QC records keep
        their results. The new labels and order show on the QC form, record view, print-outs, and
        issue notes.
      </div>

      {error ? (
        <Alert variant="error">
          <span>{error}</span>
        </Alert>
      ) : null}

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext
          items={drafts.map((draft) => draft.key)}
          strategy={verticalListSortingStrategy}
        >
          <ol className="space-y-2">
            {drafts.map((draft, index) => (
              <SortableParameterRow
                key={draft.key}
                draft={draft}
                index={index}
                disabled={pending}
                onChange={(label) => updateLabel(index, label)}
              />
            ))}
          </ol>
        </SortableContext>
      </DndContext>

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
