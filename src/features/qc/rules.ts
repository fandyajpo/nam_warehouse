import { FINAL_DECISIONS, PARAMETER_KEYS } from "@/types/domain";
import type { CheckResult, FinalDecision, ParameterKey } from "@/types/domain";

export interface QuantitySummaryValues {
  passQuantity: number;
  reworkQuantity: number;
  rejectQuantity: number;
}

export interface ValidationIssue {
  field: string;
  message: string;
}

export interface SubmitCheckInput {
  parameterKey: ParameterKey;
  result: CheckResult;
  notes?: string | null | undefined;
}

export interface SubmitValidationInput {
  totalReceived: number;
  finalDecision: FinalDecision | null | undefined;
  summary: QuantitySummaryValues;
  checks: readonly SubmitCheckInput[];
  notes?: string | null | undefined;
}

function isNonNegativeInteger(value: number): boolean {
  return Number.isInteger(value) && value >= 0;
}

export function quantityTotal(summary: QuantitySummaryValues): number {
  return summary.passQuantity + summary.reworkQuantity + summary.rejectQuantity;
}

export function quantitiesMatchTotal(totalReceived: number, summary: QuantitySummaryValues): boolean {
  return quantityTotal(summary) === totalReceived;
}

/**
 * Decision / quantity rules, kept in one place and shared by the form and the
 * server. Returns null when the decision fits the quantities, otherwise a
 * short explanation.
 */
export function getDecisionQuantityError(
  decision: FinalDecision,
  totalReceived: number,
  summary: QuantitySummaryValues,
): string | null {
  if (!isNonNegativeInteger(totalReceived) || totalReceived < 1) {
    return "Total received must be at least 1 before submission.";
  }
  if (!isNonNegativeInteger(summary.passQuantity) || !isNonNegativeInteger(summary.reworkQuantity) || !isNonNegativeInteger(summary.rejectQuantity)) {
    return "All quantities must be non-negative whole numbers.";
  }
  if (!quantitiesMatchTotal(totalReceived, summary)) {
    return `PASS + REWORK + REJECT (${quantityTotal(summary)}) must equal Total Received (${totalReceived}).`;
  }

  const { passQuantity: pass, reworkQuantity: rework, rejectQuantity: reject } = summary;

  switch (decision) {
    case "PASS":
      if (pass === totalReceived && rework === 0 && reject === 0) return null;
      return "PASS requires every received item to be passed (REWORK 0, REJECT 0).";
    case "PARTIAL_PASS":
      if (pass > 0 && rework + reject > 0) return null;
      return "PARTIAL PASS requires some passed items and some rework or rejected items.";
    case "HOLD":
      if (pass === 0 && reject === 0 && rework === totalReceived) return null;
      return "HOLD requires every item to be under rework / treatment (no passed or rejected items).";
    case "REJECT":
      if (pass === 0 && reject > 0) return null;
      return "REJECT requires no passed items and at least one rejected item.";
  }
}

/** Which decisions are valid for the given quantities. Used by the form. */
export function getAllowedDecisions(
  totalReceived: number,
  summary: QuantitySummaryValues,
): Record<FinalDecision, boolean> {
  const allowed = {} as Record<FinalDecision, boolean>;
  for (const decision of FINAL_DECISIONS) {
    allowed[decision] = getDecisionQuantityError(decision, totalReceived, summary) === null;
  }
  return allowed;
}

/**
 * Full server-side validation used before a record can move to SUBMITTED.
 */
export function validateForSubmit(input: SubmitValidationInput): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const { totalReceived, summary, finalDecision, checks } = input;

  if (!isNonNegativeInteger(totalReceived)) {
    issues.push({ field: "totalReceived", message: "Total received must be a non-negative whole number." });
  } else if (totalReceived < 1) {
    issues.push({ field: "totalReceived", message: "Total received must be at least 1 before submission." });
  }

  const quantityFields: Array<[keyof QuantitySummaryValues, string]> = [
    ["passQuantity", "PASS quantity"],
    ["reworkQuantity", "REWORK quantity"],
    ["rejectQuantity", "REJECT quantity"],
  ];
  for (const [key, label] of quantityFields) {
    const value = summary[key];
    if (!isNonNegativeInteger(value)) {
      issues.push({ field: `summary.${key}`, message: `${label} must be a non-negative whole number.` });
    }
  }

  if (
    isNonNegativeInteger(totalReceived) &&
    quantityFields.every(([key]) => isNonNegativeInteger(summary[key])) &&
    !quantitiesMatchTotal(totalReceived, summary)
  ) {
    issues.push({
      field: "summary",
      message: `PASS + REWORK + REJECT (${quantityTotal(summary)}) must equal Total Received (${totalReceived}).`,
    });
  }

  const checksByKey = new Map<ParameterKey, SubmitCheckInput>();
  for (const check of checks) {
    checksByKey.set(check.parameterKey, check);
  }

  const missingChecks: ParameterKey[] = [];
  for (const key of PARAMETER_KEYS) {
    const check = checksByKey.get(key);
    if (!check) {
      missingChecks.push(key);
      continue;
    }
    if (check.result === "ISSUE" && (!check.notes || check.notes.trim().length === 0)) {
      issues.push({ field: `checks.${key}.notes`, message: "Add a note that describes the issue." });
    }
  }
  if (missingChecks.length > 0) {
    issues.push({
      field: "checks",
      message: `Complete all ${PARAMETER_KEYS.length} inspection parameters before submission.`,
    });
  }

  if (!finalDecision) {
    issues.push({ field: "finalDecision", message: "Select a final QC decision before submission." });
  } else {
    const decisionError = getDecisionQuantityError(finalDecision, totalReceived, summary);
    if (decisionError) {
      issues.push({ field: "finalDecision", message: decisionError });
    }
    if (finalDecision === "HOLD" && (!input.notes || input.notes.trim().length === 0)) {
      issues.push({ field: "notes", message: "Add a hold reason in Notes before submission." });
    }
  }

  return issues;
}
