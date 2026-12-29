export const ROLES = ["SUPER_ADMIN", "ADMIN", "EMPLOYEE"] as const;
export type Role = (typeof ROLES)[number];

export const FINAL_DECISIONS = ["PASS", "PARTIAL_PASS", "HOLD", "REJECT"] as const;
export type FinalDecision = (typeof FINAL_DECISIONS)[number];

export const RECORD_STATUSES = ["DRAFT", "SUBMITTED", "REOPENED"] as const;
export type RecordStatus = (typeof RECORD_STATUSES)[number];

/** Special QC filter values: records where the actor is creator or QC, and records with no QC person. */
export const QC_FILTER_MINE = "mine";
export const QC_FILTER_UNASSIGNED = "unassigned";

export const PRODUCT_OPTION_KINDS = ["category", "color"] as const;
export type ProductOptionKind = (typeof PRODUCT_OPTION_KINDS)[number];

export const CHECK_RESULTS = ["OK", "ISSUE"] as const;
export type CheckResult = (typeof CHECK_RESULTS)[number];

export const PARAMETER_KEYS = [
  "material_leather",
  "color",
  "size_dimension",
  "shape_structure",
  "stitching_thread",
  "hardware_function",
  "suede_transfer_powder",
  "scratch_surface",
  "hair_on_fur",
  "mold_moisture",
] as const;
export type ParameterKey = (typeof PARAMETER_KEYS)[number];

export interface Actor {
  id: string;
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
}
