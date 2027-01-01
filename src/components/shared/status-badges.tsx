import { CheckCircle2, CirclePause, CircleX, Clock, Pencil, RotateCcw, Send, ShieldCheck } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { FINAL_DECISION_META, RECORD_STATUS_META, ROLE_META } from "@/features/qc/constants";
import type { FinalDecision, RecordStatus, Role } from "@/types/domain";

const badgeIconClass = "size-3 shrink-0";

const DECISION_ICON: Record<FinalDecision, LucideIcon> = {
  PASS: CheckCircle2,
  PARTIAL_PASS: Clock,
  HOLD: CirclePause,
  REJECT: CircleX,
};

const STATUS_ICON: Record<RecordStatus, LucideIcon> = {
  DRAFT: Pencil,
  SUBMITTED: Send,
  REOPENED: RotateCcw,
};

function BadgeWithIcon({ icon: Icon, children, ...props }: BadgeProps & { icon?: LucideIcon | undefined }) {
  return (
    <Badge {...props}>
      {Icon ? <Icon className={badgeIconClass} aria-hidden /> : null}
      {children}
    </Badge>
  );
}

export function DecisionBadge({
  decision,
  className,
}: {
  decision: FinalDecision | null;
  className?: string;
}) {
  if (!decision) {
    return (
      <Badge tone="neutral" className={className}>
        No decision
      </Badge>
    );
  }
  const meta = FINAL_DECISION_META[decision];
  return (
    <BadgeWithIcon tone={meta.tone} icon={DECISION_ICON[decision]} className={className}>
      {meta.label}
    </BadgeWithIcon>
  );
}

export function StatusBadge({ status }: { status: RecordStatus }) {
  const meta = RECORD_STATUS_META[status];
  return (
    <BadgeWithIcon tone={meta.tone} icon={STATUS_ICON[status]}>
      {meta.label}
    </BadgeWithIcon>
  );
}

export function RoleBadge({ role }: { role: Role }) {
  const tone = role === "SUPER_ADMIN" ? "ink" : role === "ADMIN" ? "accent" : "outline";
  return (
    <BadgeWithIcon tone={tone} icon={role === "EMPLOYEE" ? undefined : ShieldCheck}>
      {ROLE_META[role].label}
    </BadgeWithIcon>
  );
}

export function ActiveBadge({ isActive }: { isActive: boolean }) {
  return (
    <BadgeWithIcon tone={isActive ? "pass" : "reject"} icon={isActive ? CheckCircle2 : CircleX}>
      {isActive ? "Active" : "Inactive"}
    </BadgeWithIcon>
  );
}
