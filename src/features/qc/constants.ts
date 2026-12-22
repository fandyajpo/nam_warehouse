import type { CheckResult, FinalDecision, ParameterKey, RecordStatus, Role } from "@/types/domain";

export interface InspectionParameter {
  key: ParameterKey;
  label: string;
  hint: string;
}

/** The ten inspection parameters from the physical QC form, in order. */
export const INSPECTION_PARAMETERS: readonly InspectionParameter[] = [
  { key: "material_leather", label: "Material / Leather", hint: "Grain, feel, and material consistency" },
  { key: "color", label: "Color", hint: "Shade match, uneven dye, discoloration" },
  { key: "size_dimension", label: "Size / Dimension", hint: "Measured size against the specification" },
  { key: "shape_structure", label: "Shape / Structure", hint: "Deformation, symmetry, construction" },
  { key: "stitching_thread", label: "Stitching / Thread", hint: "Stitch density, loose or broken thread" },
  { key: "hardware_function", label: "Hardware / Function", hint: "Zippers, buckles, snaps, locks" },
  { key: "suede_transfer_powder", label: "Suede Transfer / Powder", hint: "Color transfer or powder residue" },
  { key: "scratch_surface", label: "Scratch / Surface", hint: "Scratches, scuffs, finish damage" },
  { key: "hair_on_fur", label: "Hair-on / Fur", hint: "Shedding, matting, patch gaps" },
  { key: "mold_moisture", label: "Mold / Moisture", hint: "Mold spots, dampness, odor" },
] as const;

export type StatusTone =
  | "pass"
  | "partial"
  | "hold"
  | "reject"
  | "draft"
  | "submitted"
  | "reopened"
  | "neutral";

export const FINAL_DECISION_META: Record<
  FinalDecision,
  { label: string; description: string; tone: StatusTone }
> = {
  PASS: {
    label: "PASS",
    description: "All received items passed. Rework and reject must be 0.",
    tone: "pass",
  },
  PARTIAL_PASS: {
    label: "PARTIAL PASS",
    description: "Some items passed and some need rework or are rejected.",
    tone: "partial",
  },
  HOLD: {
    label: "HOLD",
    description: "No items passed yet; every item is held for rework / treatment.",
    tone: "hold",
  },
  REJECT: {
    label: "REJECT",
    description: "No items passed and at least one item is rejected.",
    tone: "reject",
  },
};

export const RECORD_STATUS_META: Record<RecordStatus, { label: string; tone: StatusTone }> = {
  DRAFT: { label: "DRAFT", tone: "draft" },
  SUBMITTED: { label: "SUBMITTED", tone: "submitted" },
  REOPENED: { label: "REOPENED", tone: "reopened" },
};

export const CHECK_RESULT_META: Record<CheckResult, { label: string }> = {
  OK: { label: "OK" },
  ISSUE: { label: "ISSUE" },
};

export const ROLE_META: Record<Role, { label: string; description: string }> = {
  SUPER_ADMIN: {
    label: "Super Admin",
    description: "Full system access, user management, and system settings.",
  },
  ADMIN: {
    label: "Admin",
    description: "Operational access to all QC records, dashboards, and reports.",
  },
  EMPLOYEE: {
    label: "Employee",
    description: "QC operator. Creates, edits, and submits personal QC records.",
  },
};

export function getParameterLabel(key: ParameterKey): string {
  return INSPECTION_PARAMETERS.find((parameter) => parameter.key === key)?.label ?? key;
}
