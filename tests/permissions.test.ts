import { describe, expect, it } from "vitest";
import {
  canAccessAdminDashboard,
  canAccessReports,
  canAccessSettings,
  canAssignQc,
  canEditRecord,
  canManageUsers,
  canReopenRecord,
  canReopenRecords,
  canSubmitRecord,
  canUpdateUser,
  canViewAllRecords,
  canViewRecord,
  isAdminRole,
} from "@/lib/permissions";
import type { PermissionUser, RecordAccess } from "@/lib/permissions";
import type { Role } from "@/types/domain";
import { ROLES } from "@/types/domain";

function makeUser(role: Role, overrides: Partial<PermissionUser> = {}): PermissionUser {
  return { id: "user-1", role, isActive: true, ...overrides };
}

function makeRecord(overrides: Partial<RecordAccess> = {}): RecordAccess {
  return { createdBy: "creator-1", qcBy: "qc-1", status: "DRAFT", ...overrides };
}

describe("role-level permissions", () => {
  it("grants record, dashboard, report and QC assignment access to ADMIN and SUPER_ADMIN only", () => {
    for (const role of ["ADMIN", "SUPER_ADMIN"] as const) {
      expect(isAdminRole(role)).toBe(true);
      expect(canViewAllRecords(role)).toBe(true);
      expect(canAccessAdminDashboard(role)).toBe(true);
      expect(canAccessReports(role)).toBe(true);
      expect(canAssignQc(role)).toBe(true);
      expect(canReopenRecords(role)).toBe(true);
    }

    expect(isAdminRole("EMPLOYEE")).toBe(false);
    expect(canViewAllRecords("EMPLOYEE")).toBe(false);
    expect(canAccessAdminDashboard("EMPLOYEE")).toBe(false);
    expect(canAccessReports("EMPLOYEE")).toBe(false);
    expect(canAssignQc("EMPLOYEE")).toBe(false);
    expect(canReopenRecords("EMPLOYEE")).toBe(false);
  });

  it("reserves user management and system settings for SUPER_ADMIN", () => {
    for (const role of ROLES) {
      const allowed = role === "SUPER_ADMIN";
      expect(canManageUsers(role)).toBe(allowed);
      expect(canAccessSettings(role)).toBe(allowed);
    }
  });
});

describe("record visibility", () => {
  it("lets administrators view every record and employees only their own", () => {
    const record = makeRecord({ createdBy: "creator-1", qcBy: "qc-1" });
    expect(canViewRecord(makeUser("ADMIN", { id: "someone-else" }), record)).toBe(true);
    expect(canViewRecord(makeUser("SUPER_ADMIN", { id: "someone-else" }), record)).toBe(true);
    expect(canViewRecord(makeUser("EMPLOYEE", { id: "creator-1" }), record)).toBe(true);
    expect(canViewRecord(makeUser("EMPLOYEE", { id: "qc-1" }), record)).toBe(true);
    expect(canViewRecord(makeUser("EMPLOYEE", { id: "other-employee" }), record)).toBe(false);
  });

  it("denies inactive accounts even for records they own or administer", () => {
    const record = makeRecord({ createdBy: "creator-1", qcBy: "qc-1" });
    expect(canViewRecord(makeUser("EMPLOYEE", { id: "creator-1", isActive: false }), record)).toBe(false);
    expect(canViewRecord(makeUser("ADMIN", { id: "creator-1", isActive: false }), record)).toBe(false);
    expect(canEditRecord(makeUser("ADMIN", { id: "creator-1", isActive: false }), record)).toBe(false);
    expect(canReopenRecord(makeUser("ADMIN", { isActive: false }), { status: "SUBMITTED" })).toBe(false);
  });
});

describe("record editing and submitting", () => {
  it("lets owners and administrators edit draft and reopened records", () => {
    for (const status of ["DRAFT", "REOPENED"] as const) {
      const record = makeRecord({ status });
      expect(canEditRecord(makeUser("EMPLOYEE", { id: "creator-1" }), record)).toBe(true);
      expect(canEditRecord(makeUser("EMPLOYEE", { id: "qc-1" }), record)).toBe(true);
      expect(canEditRecord(makeUser("ADMIN", { id: "admin-1" }), record)).toBe(true);
      expect(canEditRecord(makeUser("SUPER_ADMIN", { id: "super-1" }), record)).toBe(true);
      expect(canEditRecord(makeUser("EMPLOYEE", { id: "other-employee" }), record)).toBe(false);
    }
  });

  it("keeps submitted records read-only for every role until an admin reopens them", () => {
    const submitted = makeRecord({ status: "SUBMITTED" });
    for (const role of ROLES) {
      expect(canEditRecord(makeUser(role, { id: "creator-1" }), submitted)).toBe(false);
      expect(canEditRecord(makeUser(role, { id: "qc-1" }), submitted)).toBe(false);
      expect(canEditRecord(makeUser(role, { id: "someone-else" }), submitted)).toBe(false);
      expect(canSubmitRecord(makeUser(role, { id: "creator-1" }), submitted)).toBe(false);
    }
    expect(canReopenRecord(makeUser("ADMIN", { id: "admin-1" }), submitted)).toBe(true);
    expect(canReopenRecord(makeUser("SUPER_ADMIN", { id: "super-1" }), submitted)).toBe(true);
    expect(canReopenRecord(makeUser("EMPLOYEE", { id: "creator-1" }), submitted)).toBe(false);
  });

  it("lets a record with no QC assignee be viewed and edited by its creator and admins", () => {
    const unassigned = makeRecord({ qcBy: null });
    expect(canViewRecord(makeUser("EMPLOYEE", { id: "creator-1" }), unassigned)).toBe(true);
    expect(canEditRecord(makeUser("EMPLOYEE", { id: "creator-1" }), unassigned)).toBe(true);
    expect(canViewRecord(makeUser("EMPLOYEE", { id: "other-employee" }), unassigned)).toBe(false);
    expect(canViewRecord(makeUser("ADMIN", { id: "admin-1" }), unassigned)).toBe(true);
  });

  it("matches submit permission to edit permission for drafts and reopened records", () => {
    const draft = makeRecord({ status: "DRAFT" });
    expect(canSubmitRecord(makeUser("EMPLOYEE", { id: "qc-1" }), draft)).toBe(true);
    expect(canSubmitRecord(makeUser("EMPLOYEE", { id: "other" }), draft)).toBe(false);
    expect(canSubmitRecord(makeUser("ADMIN", { id: "admin-1" }), draft)).toBe(true);
  });
});

describe("reopening records", () => {
  it("allows only active administrators to reopen submitted records", () => {
    expect(canReopenRecord(makeUser("ADMIN", { id: "admin-1" }), { status: "SUBMITTED" })).toBe(true);
    expect(canReopenRecord(makeUser("SUPER_ADMIN", { id: "super-1" }), { status: "SUBMITTED" })).toBe(true);
    expect(canReopenRecord(makeUser("EMPLOYEE", { id: "creator-1" }), { status: "SUBMITTED" })).toBe(false);
    expect(canReopenRecord(makeUser("ADMIN", { id: "admin-1" }), { status: "DRAFT" })).toBe(false);
    expect(canReopenRecord(makeUser("ADMIN", { id: "admin-1" }), { status: "REOPENED" })).toBe(false);
    expect(canReopenRecord(makeUser("ADMIN", { id: "admin-1", isActive: false }), { status: "SUBMITTED" })).toBe(false);
  });
});

describe("user update rules", () => {
  const superAdmin = makeUser("SUPER_ADMIN", { id: "super-1" });

  it("allows a Super Admin to change another user's role or access", () => {
    expect(canUpdateUser(superAdmin, "user-2", { targetRole: "EMPLOYEE", nextRole: "ADMIN" }).allowed).toBe(true);
    expect(canUpdateUser(superAdmin, "user-2", { targetRole: "ADMIN", nextRole: "SUPER_ADMIN" }).allowed).toBe(true);
    expect(canUpdateUser(superAdmin, "user-2", { targetRole: "EMPLOYEE", nextIsActive: false }).allowed).toBe(true);
    expect(canUpdateUser(superAdmin, "super-1", { targetRole: "SUPER_ADMIN", nextRole: "SUPER_ADMIN" }).allowed).toBe(true);
  });

  it("stops privilege loss and self lockout", () => {
    const selfRole = canUpdateUser(superAdmin, "super-1", { targetRole: "SUPER_ADMIN", nextRole: "ADMIN" });
    expect(selfRole.allowed).toBe(false);
    expect(selfRole.reason).toMatch(/own role/i);

    const selfDeactivate = canUpdateUser(superAdmin, "super-1", { targetRole: "SUPER_ADMIN", nextIsActive: false });
    expect(selfDeactivate.allowed).toBe(false);
    expect(selfDeactivate.reason).toMatch(/deactivate your own/i);
  });

  it("rejects user management by non-Super-Admins and inactive accounts", () => {
    expect(canUpdateUser(makeUser("ADMIN", { id: "admin-1" }), "user-2", { targetRole: "EMPLOYEE", nextRole: "ADMIN" }).allowed).toBe(false);
    expect(canUpdateUser(makeUser("EMPLOYEE", { id: "emp-1" }), "user-2", { targetRole: "EMPLOYEE", nextIsActive: false }).allowed).toBe(false);
    expect(canUpdateUser(makeUser("SUPER_ADMIN", { id: "super-1", isActive: false }), "user-2", { targetRole: "EMPLOYEE", nextRole: "ADMIN" }).allowed).toBe(false);
  });
});
