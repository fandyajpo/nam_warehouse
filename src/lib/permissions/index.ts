import type { RecordStatus, Role } from "@/types/domain";

export interface PermissionUser {
  id: string;
  role: Role;
  isActive: boolean;
}

export interface RecordAccess {
  createdBy: string;
  qcBy: string | null;
  status: RecordStatus;
}

export function isAdminRole(role: Role): boolean {
  return role === "ADMIN" || role === "SUPER_ADMIN";
}

export function isSuperAdmin(role: Role): boolean {
  return role === "SUPER_ADMIN";
}

export function isAccountUsable(user: PermissionUser): boolean {
  return user.isActive;
}

/** Admin and Super Admin see every record and every dashboard metric. */
export function canViewAllRecords(role: Role): boolean {
  return isAdminRole(role);
}

/** Admin and Super Admin share the operational dashboard and reports. */
export function canAccessAdminDashboard(role: Role): boolean {
  return isAdminRole(role);
}

export function canAccessReports(role: Role): boolean {
  return isAdminRole(role);
}

/** Only Super Admin manages accounts and system settings. */
export function canManageUsers(role: Role): boolean {
  return isSuperAdmin(role);
}

export function canAccessSettings(role: Role): boolean {
  return isSuperAdmin(role);
}

/** Only administrators can choose a different employee as QC operator. */
export function canAssignQc(role: Role): boolean {
  return isAdminRole(role);
}

/** Only administrators can reopen a submitted record. */
export function canReopenRecords(role: Role): boolean {
  return isAdminRole(role);
}

export function isRecordOwner(userId: string, record: Pick<RecordAccess, "createdBy" | "qcBy">): boolean {
  return record.createdBy === userId || record.qcBy === userId;
}

export function canViewRecord(user: PermissionUser, record: Pick<RecordAccess, "createdBy" | "qcBy">): boolean {
  if (!isAccountUsable(user)) return false;
  return canViewAllRecords(user.role) || isRecordOwner(user.id, record);
}

/**
 * Records can be edited by their creator / assigned QC operator and by
 * administrators while DRAFT or REOPENED. SUBMITTED records are read-only
 * for everyone until an administrator reopens them.
 */
export function canEditRecord(user: PermissionUser, record: RecordAccess): boolean {
  if (!isAccountUsable(user)) return false;
  if (record.status === "SUBMITTED") return false;
  if (!canViewRecord(user, record)) return false;
  return isAdminRole(user.role) || isRecordOwner(user.id, record);
}

export function canSubmitRecord(user: PermissionUser, record: RecordAccess): boolean {
  return canEditRecord(user, record);
}

export function canReopenRecord(user: PermissionUser, record: Pick<RecordAccess, "status">): boolean {
  if (!isAccountUsable(user)) return false;
  return canReopenRecords(user.role) && record.status === "SUBMITTED";
}

/** Only administrators can delete QC records. */
export function canDeleteRecords(role: Role): boolean {
  return isAdminRole(role);
}

/** Only administrators can roll a draft or reopened record back to an earlier version. */
export function canRollbackRecords(role: Role): boolean {
  return isAdminRole(role);
}

export interface UserUpdateDecision {
  targetRole: Role;
  nextRole?: Role;
  nextIsActive?: boolean;
}

/**
 * Super Admin edits accounts. Nobody can change their own role or deactivate
 * their own account, so the last administrator cannot lock themselves out.
 */
export function canUpdateUser(
  actor: PermissionUser,
  targetId: string,
  patch: UserUpdateDecision,
): { allowed: boolean; reason?: string } {
  if (!isAccountUsable(actor) || !canManageUsers(actor.role)) {
    return { allowed: false, reason: "You do not have permission to manage users." };
  }
  if (patch.nextRole !== undefined && patch.nextRole !== patch.targetRole) {
    if (actor.id === targetId) {
      return { allowed: false, reason: "You cannot change your own role." };
    }
  }
  if (patch.nextIsActive === false && actor.id === targetId) {
    return { allowed: false, reason: "You cannot deactivate your own account." };
  }
  return { allowed: true };
}
