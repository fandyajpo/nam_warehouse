import { describe, expect, it } from "vitest";
import {
  getAllowedDecisions,
  getDecisionQuantityError,
  quantitiesMatchTotal,
  quantityTotal,
  validateForSubmit,
} from "@/features/qc/rules";
import type { QuantitySummaryValues, SubmitCheckInput } from "@/features/qc/rules";
import { PARAMETER_KEYS } from "@/types/domain";
import type { FinalDecision, ParameterKey } from "@/types/domain";

const OK_CHECKS: SubmitCheckInput[] = PARAMETER_KEYS.map((parameterKey) => ({
  parameterKey,
  result: "OK",
}));

function summary(pass: number, rework: number, reject: number): QuantitySummaryValues {
  return { passQuantity: pass, reworkQuantity: rework, rejectQuantity: reject };
}

function validInput(overrides: Partial<Parameters<typeof validateForSubmit>[0]> = {}) {
  return {
    totalReceived: 10,
    finalDecision: "PASS" as FinalDecision | null,
    summary: summary(10, 0, 0),
    checks: OK_CHECKS,
    notes: null,
    ...overrides,
  };
}

describe("quantity equation", () => {
  it("sums PASS + REWORK + REJECT and compares against Total Received", () => {
    expect(quantityTotal(summary(6, 3, 1))).toBe(10);
    expect(quantitiesMatchTotal(10, summary(6, 3, 1))).toBe(true);
    expect(quantitiesMatchTotal(12, summary(6, 3, 1))).toBe(false);
  });

  it("returns a clear error when the quantities do not balance", () => {
    const error = getDecisionQuantityError("PARTIAL_PASS", 12, summary(6, 3, 1));
    expect(error).toMatch(/must equal Total Received/);
  });
});

describe("decision / quantity rules", () => {
  it("PASS requires every item passed with zero rework and reject", () => {
    expect(getDecisionQuantityError("PASS", 10, summary(10, 0, 0))).toBeNull();
    expect(getDecisionQuantityError("PASS", 10, summary(9, 1, 0))).toMatch(/PASS requires/);
    expect(getDecisionQuantityError("PASS", 10, summary(9, 0, 1))).toMatch(/PASS requires/);
    expect(getDecisionQuantityError("PASS", 10, summary(0, 0, 0))).toMatch(/must equal/);
  });

  it("PARTIAL PASS requires some passed items and some rework or rejected items", () => {
    expect(getDecisionQuantityError("PARTIAL_PASS", 10, summary(6, 4, 0))).toBeNull();
    expect(getDecisionQuantityError("PARTIAL_PASS", 10, summary(6, 0, 4))).toBeNull();
    expect(getDecisionQuantityError("PARTIAL_PASS", 10, summary(6, 2, 2))).toBeNull();
    expect(getDecisionQuantityError("PARTIAL_PASS", 10, summary(10, 0, 0))).toMatch(/PARTIAL PASS requires/);
    expect(getDecisionQuantityError("PARTIAL_PASS", 10, summary(0, 5, 5))).toMatch(/PARTIAL PASS requires/);
  });

  it("HOLD requires every item under rework with nothing passed or rejected", () => {
    expect(getDecisionQuantityError("HOLD", 10, summary(0, 10, 0))).toBeNull();
    expect(getDecisionQuantityError("HOLD", 10, summary(1, 9, 0))).toMatch(/HOLD requires/);
    expect(getDecisionQuantityError("HOLD", 10, summary(0, 9, 1))).toMatch(/HOLD requires/);
  });

  it("REJECT requires no passed items and at least one rejected item", () => {
    expect(getDecisionQuantityError("REJECT", 10, summary(0, 0, 10))).toBeNull();
    expect(getDecisionQuantityError("REJECT", 10, summary(0, 4, 6))).toBeNull();
    expect(getDecisionQuantityError("REJECT", 10, summary(1, 0, 9))).toMatch(/REJECT requires/);
    expect(getDecisionQuantityError("REJECT", 10, summary(0, 10, 0))).toMatch(/REJECT requires/);
  });

  it("rejects zero totals, negative values and non-integer quantities", () => {
    expect(getDecisionQuantityError("PASS", 0, summary(0, 0, 0))).toMatch(/at least 1/);
    expect(getDecisionQuantityError("PASS", -3, summary(-3, 0, 0))).toMatch(/at least 1/);
    expect(getDecisionQuantityError("PASS", 10, summary(9.5, 0.5, 0))).toMatch(/whole numbers/);
    expect(getDecisionQuantityError("PASS", 10, summary(12, -2, 0))).toMatch(/whole numbers/);
  });

  it("computes the allowed decisions for the form", () => {
    const allowed = getAllowedDecisions(10, summary(10, 0, 0));
    expect(allowed).toEqual({ PASS: true, PARTIAL_PASS: false, HOLD: false, REJECT: false });

    const mixed = getAllowedDecisions(10, summary(6, 4, 0));
    expect(mixed).toEqual({ PASS: false, PARTIAL_PASS: true, HOLD: false, REJECT: false });

    const hold = getAllowedDecisions(10, summary(0, 10, 0));
    expect(hold).toEqual({ PASS: false, PARTIAL_PASS: false, HOLD: true, REJECT: false });

    const reject = getAllowedDecisions(10, summary(0, 0, 10));
    expect(reject).toEqual({ PASS: false, PARTIAL_PASS: false, HOLD: false, REJECT: true });

    const unbalanced = getAllowedDecisions(11, summary(6, 4, 0));
    expect(Object.values(unbalanced).every((value) => value === false)).toBe(true);
  });
});

describe("validateForSubmit", () => {
  it("accepts a complete, balanced PASS record", () => {
    expect(validateForSubmit(validInput())).toEqual([]);
  });

  it("accepts HOLD when a hold reason is present in notes", () => {
    const issues = validateForSubmit(
      validInput({
        finalDecision: "HOLD",
        summary: summary(0, 10, 0),
        notes: "Waiting for dye rework from the supplier.",
      }),
    );
    expect(issues).toEqual([]);
  });

  it("requires a hold reason for HOLD", () => {
    const issues = validateForSubmit(
      validInput({ finalDecision: "HOLD", summary: summary(0, 10, 0), notes: "   " }),
    );
    expect(issues).toContainEqual(
      expect.objectContaining({ field: "notes" }),
    );
  });

  it("requires all ten inspection parameters", () => {
    const partialChecks = OK_CHECKS.slice(0, 4).map((check) => ({
      ...check,
      parameterKey: check.parameterKey as ParameterKey,
    }));
    const issues = validateForSubmit(validInput({ checks: partialChecks }));
    expect(issues).toContainEqual(expect.objectContaining({ field: "checks" }));
  });

  it("requires a note for every ISSUE finding", () => {
    const checks = OK_CHECKS.map((check) =>
      check.parameterKey === "color" ? { ...check, result: "ISSUE" as const, notes: "  " } : check,
    );
    const issues = validateForSubmit(validInput({ checks }));
    expect(issues).toContainEqual(expect.objectContaining({ field: "checks.color.notes" }));

    const fixed = OK_CHECKS.map((check) =>
      check.parameterKey === "color"
        ? { ...check, result: "ISSUE" as const, notes: "Uneven dye on two units" }
        : check,
    );
    expect(validateForSubmit(validInput({ checks: fixed }))).toEqual([]);
  });

  it("requires balanced, non-negative, non-zero quantities", () => {
    expect(validateForSubmit(validInput({ summary: summary(6, 3, 0) }))).toContainEqual(
      expect.objectContaining({ field: "summary" }),
    );
    expect(validateForSubmit(validInput({ totalReceived: 0, summary: summary(0, 0, 0), finalDecision: "PASS" }))).toContainEqual(
      expect.objectContaining({ field: "totalReceived" }),
    );
    expect(validateForSubmit(validInput({ summary: summary(10, -1, 1) }))).toContainEqual(
      expect.objectContaining({ field: "summary.reworkQuantity" }),
    );
  });

  it("requires a final decision and a decision that matches the quantities", () => {
    expect(validateForSubmit(validInput({ finalDecision: null }))).toContainEqual(
      expect.objectContaining({ field: "finalDecision" }),
    );
    expect(
      validateForSubmit(validInput({ finalDecision: "PARTIAL_PASS", summary: summary(10, 0, 0) })),
    ).toContainEqual(expect.objectContaining({ field: "finalDecision" }));
  });
});
