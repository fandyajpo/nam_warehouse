import { Badge } from "@/components/ui/badge";
import { FINAL_DECISION_META, RECORD_STATUS_META, ROLE_META } from "@/features/qc/constants";
import type { FinalDecision, RecordStatus, Role } from "@/types/domain";

export function DecisionBadge({ decision }: { decision: FinalDecision | null }) {
  if (!decision) {
    return <Badge tone="neutral">No decision</Badge>;
  }
  const meta = FINAL_DECISION_META[decision];
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

export function StatusBadge({ status }: { status: RecordStatus }) {
  const meta = RECORD_STATUS_META[status];
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

export function RoleBadge({ role }: { role: Role }) {
  const tone = role === "SUPER_ADMIN" ? "ink" : role === "ADMIN" ? "accent" : "outline";
  return <Badge tone={tone}>{ROLE_META[role].label}</Badge>;
}

export function ActiveBadge({ isActive }: { isActive: boolean }) {
  return <Badge tone={isActive ? "pass" : "reject"}>{isActive ? "Active" : "Inactive"}</Badge>;
}
