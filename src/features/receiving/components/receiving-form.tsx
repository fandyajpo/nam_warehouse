"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import {
  ArrowLeft,
  Check,
  CircleAlert,
  Info,
  Loader2,
  Save,
  Send,
} from "lucide-react";
import { toast } from "sonner";
import type { Actor, CheckResult, FinalDecision, ParameterKey } from "@/types/domain";
import { CHECK_RESULTS, FINAL_DECISIONS, PARAMETER_KEYS } from "@/types/domain";
import { FINAL_DECISION_META } from "@/features/qc/constants";
import type { InspectionParameter } from "@/features/qc/constants";
import { getAllowedDecisions, quantityTotal } from "@/features/qc/rules";
import { receivingRecordInputSchema } from "@/schemas/qc";
import type { ReceivingRecordDetail } from "@/features/qc/server/qc-service";
import { useCreateReceivingRecord } from "@/features/receiving/hooks/use-create-receiving-record";
import { useSubmitRecord } from "@/features/receiving/hooks/use-submit-record";
import { useUpdateReceivingRecord } from "@/features/receiving/hooks/use-update-receiving-record";
import { useActiveEmployees } from "@/features/users/hooks/use-active-employees";
import { useProductOptions } from "@/features/product-options/hooks/use-product-options";
import {
  ApiClientError,
  getApiErrorMessage,
  getValidationIssues,
} from "@/lib/api/client";
import { formatNumber, todayDateString } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/shared/page-header";
import { DecisionBadge } from "@/components/shared/status-badges";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DateInput } from "@/components/ui/date-input";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NumberInput } from "@/components/ui/number-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

interface CheckFormValue {
  result: "" | CheckResult;
  notes: string;
}

interface FormValues {
  receivingDate: string;
  supplier: string;
  product: string;
  category: string;
  color: string;
  size: string;
  totalReceived: number;
  receivedBy: string;
  qcBy: string;
  notes: string;
  passQuantity: number;
  reworkQuantity: number;
  rejectQuantity: number;
  finalDecision: "" | FinalDecision;
  checks: Record<ParameterKey, CheckFormValue>;
}

interface Issue {
  field: string;
  message: string;
}

const UNASSIGNED = "__unassigned__";
const NONE = "__none__";

function emptyChecks(): Record<ParameterKey, CheckFormValue> {
  const checks = {} as Record<ParameterKey, CheckFormValue>;
  for (const key of PARAMETER_KEYS) {
    checks[key] = { result: "", notes: "" };
  }
  return checks;
}

function buildDefaults(
  actor: Actor,
  isAdmin: boolean,
  record: ReceivingRecordDetail | undefined,
): FormValues {
  const checks = emptyChecks();
  if (record) {
    for (const check of record.checks) {
      checks[check.parameterKey] = { result: check.result, notes: check.notes ?? "" };
    }
  }
  return {
    receivingDate: record?.receivingDate ?? todayDateString(),
    supplier: record?.supplier ?? "",
    product: record?.product ?? "",
    category: record?.category ?? "",
    color: record?.color ?? "",
    size: record?.size ?? "",
    totalReceived: record?.totalReceived ?? 0,
    receivedBy: record?.receivedBy ?? actor.name,
    qcBy: record ? (record.qcBy?.id ?? "") : isAdmin ? "" : actor.id,
    notes: record?.notes ?? "",
    passQuantity: record?.summary.passQuantity ?? 0,
    reworkQuantity: record?.summary.reworkQuantity ?? 0,
    rejectQuantity: record?.summary.rejectQuantity ?? 0,
    finalDecision: record?.finalDecision ?? "",
    checks,
  };
}

function safeNumber(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function buildPayload(
  values: FormValues,
  isAdmin: boolean,
  parameters: readonly InspectionParameter[],
) {
  const trimmed = (value: string) => value.trim();
  const checks = parameters.flatMap((parameter) => {
    const check = values.checks[parameter.key];
    if (!check || check.result === "" || !(CHECK_RESULTS as readonly string[]).includes(check.result)) {
      return [];
    }
    const notes = check.notes.trim();
    return [
      {
        parameterKey: parameter.key,
        result: check.result,
        ...(notes.length > 0 ? { notes } : {}),
      },
    ];
  });

  return {
    receivingDate: trimmed(values.receivingDate),
    supplier: trimmed(values.supplier),
    product: trimmed(values.product),
    ...(trimmed(values.category) ? { category: trimmed(values.category) } : {}),
    ...(trimmed(values.color) ? { color: trimmed(values.color) } : {}),
    ...(trimmed(values.size) ? { size: trimmed(values.size) } : {}),
    totalReceived: values.totalReceived,
    receivedBy: trimmed(values.receivedBy),
    ...(isAdmin ? { qcBy: values.qcBy ? values.qcBy : null } : {}),
    ...(trimmed(values.notes) ? { notes: trimmed(values.notes) } : {}),
    summary: {
      passQuantity: values.passQuantity,
      reworkQuantity: values.reworkQuantity,
      rejectQuantity: values.rejectQuantity,
    },
    checks,
    finalDecision: values.finalDecision === "" ? null : values.finalDecision,
  };
}

export function ReceivingForm({
  actor,
  mode,
  record,
  parameters,
}: {
  actor: Actor;
  mode: "create" | "edit";
  record?: ReceivingRecordDetail;
  parameters: InspectionParameter[];
}) {
  const router = useRouter();
  const isAdmin = actor.role === "ADMIN" || actor.role === "SUPER_ADMIN";
  const createRecord = useCreateReceivingRecord();
  const updateRecord = useUpdateReceivingRecord();
  const submitRecord = useSubmitRecord();
  const [issues, setIssues] = useState<Issue[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState<"draft" | "submit" | null>(null);

  const defaultValues = useMemo(
    () => buildDefaults(actor, isAdmin, record),
    [actor, isAdmin, record],
  );
  const {
    register,
    handleSubmit,
    control,
    setValue,
    setError,
    getValues,
    formState: { errors },
  } = useForm<FormValues>({ defaultValues, mode: "onBlur" });

  const employeesQuery = useActiveEmployees(isAdmin);
  const productOptionsQuery = useProductOptions();

  const categoryOptions = useMemo(() => {
    const list = [...(productOptionsQuery.data?.categories ?? [])]
      .sort((a, b) => b.usage - a.usage || a.name.localeCompare(b.name))
      .map((option) => option.name);
    return record?.category && !list.includes(record.category) ? [...list, record.category] : list;
  }, [productOptionsQuery.data?.categories, record]);

  const colorOptions = useMemo(() => {
    const list = [...(productOptionsQuery.data?.colors ?? [])]
      .sort((a, b) => b.usage - a.usage || a.name.localeCompare(b.name))
      .map((option) => option.name);
    return record?.color && !list.includes(record.color) ? [...list, record.color] : list;
  }, [productOptionsQuery.data?.colors, record]);

  const categoryValue = useWatch({ control, name: "category" });
  const sizeValue = useWatch({ control, name: "size" });

  const sizeOptions = useMemo(() => {
    const data = productOptionsQuery.data;
    if (!data) return [];
    const selected = data.categories.find(
      (category) => category.name.toLowerCase() === categoryValue.trim().toLowerCase(),
    );
    const list = selected
      ? data.sizes
          .filter((size) => size.categoryId === selected.id)
          .sort((a, b) => b.usage - a.usage || a.name.localeCompare(b.name))
          .map((size) => size.name)
      : [];
    const savedSize = record?.size;
    const keepSaved =
      savedSize &&
      record?.category &&
      record.category.toLowerCase() === categoryValue.trim().toLowerCase() &&
      !list.includes(savedSize);
    return keepSaved && savedSize ? [...list, savedSize] : list;
  }, [productOptionsQuery.data, categoryValue, record]);

  const employeeOptions = useMemo(() => {
    const list = employeesQuery.data ?? [];
    if (record?.qcBy && !list.some((employee) => employee.id === record.qcBy?.id)) {
      return [
        ...list,
        {
          id: record.qcBy.id,
          name: `${record.qcBy.name} (inactive — current assignee)`,
          email: "",
        },
      ];
    }
    return list;
  }, [employeesQuery.data, record]);

  const qcByValue = useWatch({ control, name: "qcBy" });
  const totalRaw = useWatch({ control, name: "totalReceived" });
  const passRaw = useWatch({ control, name: "passQuantity" });
  const reworkRaw = useWatch({ control, name: "reworkQuantity" });
  const rejectRaw = useWatch({ control, name: "rejectQuantity" });
  const finalDecisionValue = useWatch({ control, name: "finalDecision" });
  const checksValue = useWatch({ control, name: "checks" });
  const colorValue = useWatch({ control, name: "color" });
  const notesValue = useWatch({ control, name: "notes" });
  const receivingDateValue = useWatch({ control, name: "receivingDate" });

  // On a new record, prefill the options from the user's last saved record.
  const prefilledRef = useRef(false);
  useEffect(() => {
    if (mode !== "create" || record || prefilledRef.current) return;
    const data = productOptionsQuery.data;
    if (!data) return;
    prefilledRef.current = true;
    const last = data.lastUsed;
    if (!last) return;
    const current = getValues();
    const category = data.categories.find(
      (option) => option.name.toLowerCase() === (last.category ?? "").trim().toLowerCase(),
    );
    if (category && !current.category) {
      setValue("category", category.name, { shouldDirty: false });
    }
    const color = data.colors.find(
      (option) => option.name.toLowerCase() === (last.color ?? "").trim().toLowerCase(),
    );
    if (color && !current.color) {
      setValue("color", color.name, { shouldDirty: false });
    }
    if (category && last.size && !current.size) {
      const size = data.sizes.find(
        (option) =>
          option.categoryId === category.id &&
          option.name.toLowerCase() === last.size?.trim().toLowerCase(),
      );
      if (size) setValue("size", size.name, { shouldDirty: false });
    }
  }, [mode, record, productOptionsQuery.data, getValues, setValue]);

  const total = safeNumber(totalRaw);
  const summary = {
    passQuantity: safeNumber(passRaw),
    reworkQuantity: safeNumber(reworkRaw),
    rejectQuantity: safeNumber(rejectRaw),
  };
  const sum = quantityTotal(summary);
  const difference = sum - total;
  const balanced = difference === 0;
  const allowedDecisions = getAllowedDecisions(total, summary);
  const issuesChecks = parameters.filter(
    (parameter) => checksValue[parameter.key]?.result === "ISSUE" && !checksValue[parameter.key]?.notes.trim(),
  );
  const selectedChecks = parameters.filter((parameter) => checksValue[parameter.key]?.result).length;
  const decisionError =
    finalDecisionValue !== "" && !allowedDecisions[finalDecisionValue]
      ? FINAL_DECISION_META[finalDecisionValue].description
      : null;

  function clearFeedback() {
    if (issues.length > 0) setIssues([]);
    if (formError) setFormError(null);
  }

  function selectCheck(key: ParameterKey, result: CheckResult) {
    setValue(`checks.${key}.result`, result, { shouldDirty: true });
    clearFeedback();
  }

  function applyZodIssues(list: Issue[]) {
    setIssues(list);
    for (const issue of list) {
      const [head, second] = issue.field.split(".");
      if (
        head === "supplier" ||
        head === "product" ||
        head === "category" ||
        head === "color" ||
        head === "size" ||
        head === "receivingDate" ||
        head === "totalReceived" ||
        head === "receivedBy" ||
        head === "qcBy" ||
        head === "notes" ||
        head === "finalDecision"
      ) {
        setError(head, { message: issue.message });
      } else if (head === "summary" && second === "passQuantity") {
        setError("passQuantity", { message: issue.message });
      } else if (head === "summary" && second === "reworkQuantity") {
        setError("reworkQuantity", { message: issue.message });
      } else if (head === "summary" && second === "rejectQuantity") {
        setError("rejectQuantity", { message: issue.message });
      }
    }
  }

  async function runAction(intent: "draft" | "submit") {
    clearFeedback();
    const values = getValues();
    const payload = buildPayload(values, isAdmin, parameters);
    const parsed = receivingRecordInputSchema.safeParse(payload);
    if (!parsed.success) {
      applyZodIssues(
        parsed.error.issues.map((issue) => ({
          field: issue.path.map(String).join(".") || "_form",
          message: issue.message,
        })),
      );
      toast.error("Check the highlighted fields.");
      return;
    }

    setPending(intent);
    try {
      let saved: ReceivingRecordDetail;
      if (mode === "create") {
        saved = await createRecord.mutateAsync(parsed.data);
      } else if (record) {
        saved = await updateRecord.mutateAsync({ id: record.id, data: parsed.data });
      } else {
        throw new Error("Missing record for edit.");
      }

      if (intent === "submit") {
        try {
          await submitRecord.mutateAsync(saved.id);
          toast.success(`QC record ${saved.receivingNumber} submitted.`);
          router.push(`/receiving/${saved.id}`);
          router.refresh();
          return;
        } catch (error) {
          const serverIssues = getValidationIssues(error);
          toast.error(
            serverIssues[0]?.message ??
              `Saved as draft, but submission failed: ${getApiErrorMessage(error)}`,
          );
          router.push(`/receiving/${saved.id}`);
          router.refresh();
          return;
        }
      }

      toast.success(mode === "create" ? `Draft ${saved.receivingNumber} created.` : "Draft saved.", {
        action: { label: "View record", onClick: () => router.push(`/receiving/${saved.id}`) },
      });
      router.push(`/receiving/${saved.id}`);
      router.refresh();
    } catch (error) {
      const serverIssues = getValidationIssues(error);
      const message = getApiErrorMessage(error);
      if (serverIssues.length > 0) setIssues(serverIssues);
      if (error instanceof ApiClientError && error.fields) {
        for (const [field, fieldMessages] of Object.entries(error.fields)) {
          const messageText = fieldMessages[0];
          if (!messageText) continue;
          if (
            field === "supplier" ||
            field === "product" ||
            field === "category" ||
            field === "color" ||
            field === "size" ||
            field === "receivingDate" ||
            field === "totalReceived" ||
            field === "receivedBy" ||
            field === "qcBy" ||
            field === "notes" ||
            field === "finalDecision"
          ) {
            setError(field, { message: messageText });
          }
        }
      }
      setFormError(message);
      toast.error(message);
    } finally {
      setPending(null);
    }
  }

  const submitForm = handleSubmit(() => runAction("submit"));
  const cancelHref = mode === "edit" && record ? `/receiving/${record.id}` : "/receiving";
  const busy = pending !== null;

  return (
    <form onSubmit={(event) => void submitForm(event)} noValidate className="space-y-5">
      <PageHeader
        eyebrow={mode === "create" ? "Receiving form" : `${record?.receivingNumber ?? "QC record"} — edit`}
        title={mode === "create" ? "New receiving & QC record" : "Edit QC record"}
        description={
          mode === "create"
            ? "Fill in the receiving and QC inspection form. You can save a draft at any time. Submit when all required fields are complete."
            : "Update the record and save. Draft and reopened records stay editable. Submitted records lock until an admin reopens them. Every edit is saved in the record history."
        }
        actions={
          <Button asChild variant="outline">
            <Link href={cancelHref}>
              <ArrowLeft />
              Cancel
            </Link>
          </Button>
        }
      />

      {formError ? (
        <Alert variant="error">
          <CircleAlert />
          <span>{formError}</span>
        </Alert>
      ) : null}

      {issues.length > 0 ? (
        <Alert variant="error">
          <CircleAlert />
          <div>
            <p className="font-semibold">Fix these issues before continuing:</p>
            <ul className="mt-1.5 list-disc space-y-0.5 pl-4">
              {issues.map((issue, index) => (
                <li key={`${issue.field}-${index}`}>{issue.message}</li>
              ))}
            </ul>
          </div>
        </Alert>
      ) : null}

      {/* SECTION A */}
      <Card>
        <CardHeader>
          <CardTitle>
            <span className="mr-2 inline-flex size-5 items-center justify-center rounded-[4px] bg-accent text-[11px] font-bold text-white">1</span>
            Receiving information
          </CardTitle>
          <CardDescription>Record details and the people involved.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="receivingNumber">Receiving number</Label>
              <Input
                id="receivingNumber"
                value={record?.receivingNumber ?? "Generated on save"}
                placeholder="Generated on save"
                readOnly
                disabled
                className="font-mono text-[13px]"
              />
              <p className="text-[11px] text-muted">Unique number, generated automatically.</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="receivingDate">Receiving date *</Label>
              <DateInput
                id="receivingDate"
                value={receivingDateValue ?? ""}
                onChange={(value) => {
                  setValue("receivingDate", value, { shouldDirty: true, shouldValidate: true });
                  clearFeedback();
                }}
                aria-invalid={Boolean(errors.receivingDate)}
              />
              {errors.receivingDate ? (
                <p className="text-xs font-medium text-reject">{errors.receivingDate.message}</p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="receivedBy">Received by *</Label>
              <Input
                id="receivedBy"
                placeholder="Person who received the goods"
                aria-invalid={Boolean(errors.receivedBy)}
                {...register("receivedBy")}
              />
              {errors.receivedBy ? (
                <p className="text-xs font-medium text-reject">{errors.receivedBy.message}</p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="supplier">Supplier / Production *</Label>
              <Input
                id="supplier"
                placeholder="e.g. PT Sumber Kulit"
                aria-invalid={Boolean(errors.supplier)}
                {...register("supplier")}
              />
              {errors.supplier ? (
                <p className="text-xs font-medium text-reject">{errors.supplier.message}</p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="product">Product *</Label>
              <Input
                id="product"
                placeholder="e.g. Leather Tote Bag"
                aria-invalid={Boolean(errors.product)}
                {...register("product")}
              />
              {errors.product ? (
                <p className="text-xs font-medium text-reject">{errors.product.message}</p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="category">Category</Label>
              <Select
                value={categoryValue}
                onValueChange={(value) => {
                  const nextCategory = value === NONE ? "" : value;
                  setValue("category", nextCategory, { shouldDirty: true });
                  const data = productOptionsQuery.data;
                  const selected = data?.categories.find(
                    (category) => category.name.toLowerCase() === nextCategory.trim().toLowerCase(),
                  );
                  const nextSizes = selected
                    ? (data?.sizes ?? [])
                        .filter((size) => size.categoryId === selected.id)
                        .map((size) => size.name)
                    : [];
                  if (sizeValue && !nextSizes.includes(sizeValue)) {
                    setValue("size", "", { shouldDirty: true });
                  }
                  clearFeedback();
                }}
              >
                <SelectTrigger id="category" aria-invalid={Boolean(errors.category)}>
                  <SelectValue placeholder={productOptionsQuery.isPending ? "Loading…" : "Optional"} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>None</SelectItem>
                  {categoryOptions.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.category ? (
                <p className="text-xs font-medium text-reject">{errors.category.message}</p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="color">Color</Label>
              <Select
                value={colorValue}
                onValueChange={(value) => {
                  setValue("color", value === NONE ? "" : value, { shouldDirty: true });
                  clearFeedback();
                }}
              >
                <SelectTrigger id="color" aria-invalid={Boolean(errors.color)}>
                  <SelectValue placeholder={productOptionsQuery.isPending ? "Loading…" : "Optional"} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>None</SelectItem>
                  {colorOptions.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.color ? (
                <p className="text-xs font-medium text-reject">{errors.color.message}</p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="size">Size</Label>
              <Select
                value={sizeValue}
                disabled={!categoryValue}
                onValueChange={(value) => {
                  setValue("size", value === NONE ? "" : value, { shouldDirty: true });
                  clearFeedback();
                }}
              >
                <SelectTrigger id="size" aria-invalid={Boolean(errors.size)}>
                  <SelectValue placeholder={categoryValue ? "Optional" : "Pick a category first"} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>None</SelectItem>
                  {sizeOptions.map((option) => (
                    <SelectItem key={option} value={option}>
                      {option}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.size ? (
                <p className="text-xs font-medium text-reject">{errors.size.message}</p>
              ) : null}
              {categoryValue && sizeOptions.length === 0 ? (
                <p className="text-[11px] text-muted">No sizes for this category yet.</p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="createdByDisplay">Created by</Label>
              <Input
                id="createdByDisplay"
                value={record ? record.createdBy.name : actor.name}
                placeholder="Record creator"
                readOnly
                disabled
              />
              <p className="text-[11px] text-muted">
                {isAdmin
                  ? "Record creator. This is separate from the QC operator."
                  : "You created this record. The creator is recorded automatically."}
              </p>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="qcBy">QC by</Label>
              {isAdmin ? (
                <>
                  <Select
                    value={qcByValue}
                    onValueChange={(value) => {
                      setValue("qcBy", value === UNASSIGNED ? "" : value, { shouldDirty: true });
                      clearFeedback();
                    }}
                  >
                    <SelectTrigger id="qcBy" aria-invalid={Boolean(errors.qcBy)}>
                      <SelectValue
                        placeholder={employeesQuery.isPending ? "Loading employees…" : "Select QC operator"}
                      />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={UNASSIGNED}>Unassigned</SelectItem>
                      {employeeOptions.map((employee) => (
                        <SelectItem key={employee.id} value={employee.id}>
                          {employee.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {errors.qcBy ? (
                    <p className="text-xs font-medium text-reject">{errors.qcBy.message}</p>
                  ) : (
                    <p className="text-[11px] text-muted">
                      Optional. Pick the active employee responsible for QC, or leave it unassigned.
                    </p>
                  )}
                </>
              ) : (
                <>
                  <Input id="qcBy" value={actor.name} placeholder="QC operator" readOnly disabled />
                  <p className="text-[11px] text-muted">
                    You are automatically the QC operator for your records. QC assignment is not editable.
                  </p>
                </>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="totalReceived">Total received quantity *</Label>
              <NumberInput
                id="totalReceived"
                placeholder="e.g. 100"
                aria-invalid={Boolean(errors.totalReceived)}
                {...register("totalReceived", { valueAsNumber: true })}
              />
              {errors.totalReceived ? (
                <p className="text-xs font-medium text-reject">{errors.totalReceived.message}</p>
              ) : null}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="notes">Notes</Label>
            <Textarea
              id="notes"
              placeholder="Receiving remarks. A hold reason is required in Notes when the final decision is HOLD."
              {...register("notes")}
            />
            {errors.notes ? <p className="text-xs font-medium text-reject">{errors.notes.message}</p> : null}
          </div>
        </CardContent>
      </Card>

      {/* SECTION B */}
      <Card>
        <CardHeader>
          <CardTitle>
            <span className="mr-2 inline-flex size-5 items-center justify-center rounded-[4px] bg-accent text-[11px] font-bold text-white">2</span>
            QC quantity summary
          </CardTitle>
          <CardDescription>
            PASS + REWORK / TREATMENT + REJECT must equal the Total Received quantity before submission.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-[5px] border border-line bg-paper/70 p-3">
              <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-muted">Total received</p>
              <p className="tabular mt-1.5 font-serif text-2xl font-semibold text-ink">{formatNumber(total)}</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="passQuantity" className="text-pass">
                PASS quantity
              </Label>
              <NumberInput
                id="passQuantity"
                placeholder="e.g. 90"
                aria-invalid={Boolean(errors.passQuantity)}
                {...register("passQuantity", { valueAsNumber: true })}
              />
              {errors.passQuantity ? (
                <p className="text-xs font-medium text-reject">{errors.passQuantity.message}</p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="reworkQuantity" className="text-rework">
                Rework / treatment
              </Label>
              <NumberInput
                id="reworkQuantity"
                placeholder="e.g. 8"
                aria-invalid={Boolean(errors.reworkQuantity)}
                {...register("reworkQuantity", { valueAsNumber: true })}
              />
              {errors.reworkQuantity ? (
                <p className="text-xs font-medium text-reject">{errors.reworkQuantity.message}</p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rejectQuantity" className="text-reject">
                REJECT quantity
              </Label>
              <NumberInput
                id="rejectQuantity"
                placeholder="e.g. 2"
                aria-invalid={Boolean(errors.rejectQuantity)}
                {...register("rejectQuantity", { valueAsNumber: true })}
              />
              {errors.rejectQuantity ? (
                <p className="text-xs font-medium text-reject">{errors.rejectQuantity.message}</p>
              ) : null}
            </div>
          </div>

          <div
            className={cn(
              "flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[5px] border px-3 py-2.5 text-[13px]",
              balanced && total > 0
                ? "border-pass/30 bg-pass-soft text-accent-strong"
                : "border-rework/40 bg-rework-soft text-[#78350f]",
            )}
            role="status"
          >
            <span className="tabular font-semibold">
              {formatNumber(summary.passQuantity)} + {formatNumber(summary.reworkQuantity)} +{" "}
              {formatNumber(summary.rejectQuantity)} = {formatNumber(sum)}
            </span>
            <span>vs Total Received {formatNumber(total)}</span>
            {balanced ? (
              <span className="font-bold uppercase tracking-[0.06em]">
                {total > 0 ? "Balanced" : "Enter the total quantity"}
              </span>
            ) : (
              <span className="font-bold uppercase tracking-[0.06em]">
                {difference > 0 ? `Over by ${formatNumber(difference)}` : `Short by ${formatNumber(Math.abs(difference))}`} — fix before submission
              </span>
            )}
          </div>
        </CardContent>
      </Card>

      {/* SECTION C */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>
              <span className="mr-2 inline-flex size-5 items-center justify-center rounded-[4px] bg-accent text-[11px] font-bold text-white">3</span>
              Main findings
            </CardTitle>
            <CardDescription>
              Mark each inspection parameter OK or ISSUE. ISSUE needs a short note that describes the defect.
            </CardDescription>
          </div>
          <span
            className={cn(
              "tabular rounded-[3px] border px-2 py-1 text-[11px] font-bold uppercase tracking-[0.08em]",
              selectedChecks === parameters.length
                ? "border-pass/30 bg-pass-soft text-accent-strong"
                : "border-line bg-paper text-ink-soft",
            )}
          >
            {selectedChecks} / {parameters.length} inspected
          </span>
        </CardHeader>
        <div className="border-t border-line">
          {parameters.map((parameter, index) => {
            const check = checksValue[parameter.key] ?? { result: "", notes: "" };
            const issueMissingNote = check.result === "ISSUE" && check.notes.trim().length === 0;
            return (
              <div
                key={parameter.key}
                className={cn(
                  "grid grid-cols-1 gap-2.5 border-b border-line px-4 py-3.5 last:border-b-0 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:items-start md:gap-6",
                  check.result === "ISSUE" && "bg-reject-soft/30",
                )}
              >
                <div className="flex items-start gap-2.5">
                  <span className="tabular mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-[3px] border border-line bg-white text-[10px] font-bold text-muted">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div>
                    <p className="text-[13px] font-semibold text-ink">{parameter.label}</p>
                    <p className="mt-0.5 text-xs text-muted">{parameter.hint}</p>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <div
                    className="inline-flex overflow-hidden rounded-[4px] border border-line-strong bg-white"
                    role="group"
                    aria-label={`${parameter.label} result`}
                  >
                    <button
                      type="button"
                      aria-pressed={check.result === "OK"}
                      onClick={() => selectCheck(parameter.key, "OK")}
                      className={cn(
                        "inline-flex h-8 items-center gap-1.5 px-3 text-xs font-bold uppercase tracking-[0.06em] transition-colors",
                        check.result === "OK" ? "bg-pass text-white" : "text-ink-soft hover:bg-paper-2",
                      )}
                    >
                      <Check className="size-3.5" />
                      OK
                    </button>
                    <button
                      type="button"
                      aria-pressed={check.result === "ISSUE"}
                      onClick={() => selectCheck(parameter.key, "ISSUE")}
                      className={cn(
                        "inline-flex h-8 items-center gap-1.5 border-l border-line-strong px-3 text-xs font-bold uppercase tracking-[0.06em] transition-colors",
                        check.result === "ISSUE" ? "bg-reject text-white" : "text-ink-soft hover:bg-paper-2",
                      )}
                    >
                      <CircleAlert className="size-3.5" />
                      ISSUE
                    </button>
                  </div>
                  <Input
                    placeholder={check.result === "ISSUE" ? "Describe the issue (required for submission)" : "Notes (optional)"}
                    aria-label={`${parameter.label} notes`}
                    aria-invalid={issueMissingNote}
                    className="h-8 text-[13px]"
                    {...register(`checks.${parameter.key}.notes`)}
                  />
                  {issueMissingNote ? (
                    <p className="text-[11px] font-medium text-rework">
                      Add a note that describes the issue.
                    </p>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* SECTION D */}
      <Card>
        <CardHeader>
          <CardTitle>
            <span className="mr-2 inline-flex size-5 items-center justify-center rounded-[4px] bg-accent text-[11px] font-bold text-white">4</span>
            Final QC decision
          </CardTitle>
          <CardDescription>
            Choose one final decision for the whole record. On submit, QCMS checks that it matches the quantity totals.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2" role="radiogroup" aria-label="Final QC decision">
            {FINAL_DECISIONS.map((decision) => {
              const meta = FINAL_DECISION_META[decision];
              const allowed = allowedDecisions[decision];
              const selected = finalDecisionValue === decision;
              const toneClass =
                meta.tone === "pass"
                  ? "border-pass/40 bg-pass-soft/70"
                  : meta.tone === "partial"
                    ? "border-gold/60 bg-[#fbf3cf]/70"
                    : meta.tone === "hold"
                      ? "border-rework/40 bg-rework-soft/70"
                      : "border-reject/40 bg-reject-soft/70";
              return (
                <label
                  key={decision}
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-[8px] border-2 p-4 transition-[border-color,box-shadow,transform] duration-150 focus-within:ring-2 focus-within:ring-ink/25 active:scale-[0.99]",
                    toneClass,
                    selected
                      ? "border-ink shadow-hard ring-2 ring-ink/10"
                      : "hover:border-ink/40 hover:shadow-hard-sm",
                  )}
                >
                  <input
                    type="radio"
                    name="finalDecision"
                    value={decision}
                    checked={selected}
                    onChange={() => {
                      setValue("finalDecision", decision, { shouldDirty: true });
                      clearFeedback();
                    }}
                    className="mt-1 size-4 accent-accent"
                  />
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2">
                      <DecisionBadge decision={decision} className="px-2.5 py-1 text-xs" />
                    </span>
                    <span className="mt-2 block text-[13px] leading-relaxed text-ink-soft">{meta.description}</span>
                    <span
                      className={cn(
                        "mt-1.5 block text-[11px] font-semibold",
                        allowed ? "text-pass" : "text-rework",
                      )}
                    >
                      {allowed
                        ? "Matches the current quantities."
                        : "Does not match the current quantities. You can still save it as a draft."}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>

          {finalDecisionValue !== "" && decisionError ? (
            <Alert variant="warning">
              <Info />
              <span>{decisionError}</span>
            </Alert>
          ) : null}
          {issuesChecks.length > 0 ? (
            <Alert variant="warning">
              <Info />
              <span>
                {issuesChecks.length} ISSUE finding{issuesChecks.length === 1 ? " needs" : "s need"} a note
                before submission: {issuesChecks.map((item) => item.label).join(", ")}.
              </span>
            </Alert>
          ) : null}
          {finalDecisionValue === "HOLD" && notesValue.trim().length === 0 ? (
            <Alert variant="warning">
              <Info />
              <span>HOLD requires a reason in the Notes field (Section A).</span>
            </Alert>
          ) : null}
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-card border border-line bg-white p-3 text-xs shadow-hard-sm sm:hidden">
        <div className="col-span-2 flex items-center justify-between gap-2 border-b border-line pb-2">
          <span className="text-[10px] font-bold uppercase tracking-[0.09em] text-muted">Summary</span>
          {finalDecisionValue ? (
            <DecisionBadge decision={finalDecisionValue} />
          ) : (
            <span className="text-[11px] text-muted">No decision yet</span>
          )}
        </div>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.09em] text-muted">Category</p>
          <p className="mt-0.5 font-medium text-ink">{categoryValue || "—"}</p>
        </div>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.09em] text-muted">Color / Size</p>
          <p className="mt-0.5 font-medium text-ink">
            {[colorValue, sizeValue].filter(Boolean).join(" · ") || "—"}
          </p>
        </div>
        <div className="col-span-2 border-t border-line pt-2">
          <p className="text-[10px] font-bold uppercase tracking-[0.09em] text-muted">Result</p>
          <p className="tabular mt-0.5 font-medium">
            <span className="text-pass">{formatNumber(summary.passQuantity)} pass</span> ·{" "}
            <span className="text-rework">{formatNumber(summary.reworkQuantity)} rework</span> ·{" "}
            <span className="text-reject">{formatNumber(summary.rejectQuantity)} reject</span>
          </p>
        </div>
      </div>

      <div className="sticky bottom-3 z-20 flex flex-col gap-3 rounded-card border border-ink bg-white/95 px-4 py-3 shadow-hard backdrop-blur-sm sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs leading-relaxed text-muted">
          <span className="font-semibold text-ink">Draft saves</span> can have unfinished inspection parameters
          and totals that do not match. <span className="font-semibold text-ink">To submit</span>, complete all 10
          inspection parameters, match the quantity totals, and choose a final decision.
        </p>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button type="button" variant="outline" onClick={() => void runAction("draft")} disabled={busy}>
            {pending === "draft" ? <Loader2 className="animate-spin" /> : <Save />}
            {pending === "draft" ? "Saving…" : "Save draft"}
          </Button>
          <Button type="submit" disabled={busy}>
            {pending === "submit" ? <Loader2 className="animate-spin" /> : <Send />}
            {pending === "submit" ? "Submitting…" : "Save and submit"}
          </Button>
        </div>
      </div>
    </form>
  );
}
