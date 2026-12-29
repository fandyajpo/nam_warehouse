import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { auditLogs } from "@/lib/db/schema";
import {
  asActor,
  captureAppError,
  clearEmails,
  createTestContext,
  seedUser,
} from "./helpers/fixtures";
import type { SeededUser, TestContext } from "./helpers/fixtures";
import { createQcService } from "@/features/qc/server/qc-service";
import type { QcService, ReceivingRecordDetail } from "@/features/qc/server/qc-service";
import { PARAMETER_KEYS } from "@/types/domain";

let ctx: TestContext;
let qc: QcService;
let superAdmin: SeededUser;
let admin: SeededUser;
let admin2: SeededUser;
let employee1: SeededUser;
let employee2: SeededUser;
let inactiveEmployee: SeededUser;
let inactiveAdmin: SeededUser;

function allOkChecks() {
  return PARAMETER_KEYS.map((parameterKey) => ({ parameterKey, result: "OK" as const }));
}

function recordInput(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    receivingDate: "2026-02-10",
    supplier: "PT Kulit Nusantara",
    product: "Dompet Kulit",
    category: "BAG",
    color: "BROWN",
    size: "M",
    totalReceived: 10,
    receivedBy: "Rina",
    notes: "Checked against the approved sample.",
    summary: { passQuantity: 10, reworkQuantity: 0, rejectQuantity: 0 },
    checks: allOkChecks(),
    finalDecision: "PASS",
    ...overrides,
  };
}

function inputFromDetail(
  detail: ReceivingRecordDetail,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    receivingDate: detail.receivingDate,
    supplier: detail.supplier,
    product: detail.product,
    ...(detail.category ? { category: detail.category } : {}),
    ...(detail.color ? { color: detail.color } : {}),
    ...(detail.size ? { size: detail.size } : {}),
    totalReceived: detail.totalReceived,
    receivedBy: detail.receivedBy,
    qcBy: detail.qcBy?.id ?? null,
    ...(detail.notes ? { notes: detail.notes } : {}),
    summary: { ...detail.summary },
    checks: detail.checks.map((check) => ({
      parameterKey: check.parameterKey,
      result: check.result,
      ...(check.notes ? { notes: check.notes } : {}),
    })),
    finalDecision: detail.finalDecision,
    ...overrides,
  };
}

interface IssueDetail {
  field: string;
  message: string;
}

beforeAll(async () => {
  ctx = await createTestContext();
  qc = createQcService({ db: ctx.db });
  superAdmin = await seedUser(ctx.db, { name: "Sari Super", email: "super@example.com", role: "SUPER_ADMIN" });
  admin = await seedUser(ctx.db, { name: "Andi Admin", email: "admin@example.com", role: "ADMIN" });
  admin2 = await seedUser(ctx.db, { name: "Ayu Admin", email: "admin2@example.com", role: "ADMIN" });
  employee1 = await seedUser(ctx.db, { name: "Ayu Employee", email: "ayu@example.com", role: "EMPLOYEE" });
  employee2 = await seedUser(ctx.db, { name: "Budi Employee", email: "budi@example.com", role: "EMPLOYEE" });
  inactiveEmployee = await seedUser(ctx.db, {
    name: "Citra Inactive",
    email: "citra@example.com",
    role: "EMPLOYEE",
    isActive: false,
  });
  inactiveAdmin = await seedUser(ctx.db, {
    name: "Dedi Inactive Admin",
    email: "dedi@example.com",
    role: "ADMIN",
    isActive: false,
  });
});

afterAll(async () => {
  await ctx.close();
});

describe("record creation and assignment", () => {
  it("lets employees create drafts with themselves as createdBy and qcBy", async () => {
    const created = await qc.createRecord(
      asActor(employee1),
      recordInput({ receivingDate: "2026-01-05", supplier: "PT Alpha", product: "Bag" }),
    );

    expect(created.receivingNumber).toBe("RCV-20260105-0001");
    expect(created.status).toBe("DRAFT");
    expect(created.createdBy).toEqual({ id: employee1.id, name: employee1.name });
    expect(created.qcBy).toEqual({ id: employee1.id, name: employee1.name });
    expect(created.submittedAt).toBeNull();
    expect(created.checks).toHaveLength(PARAMETER_KEYS.length);
  });

  it("numbers records sequentially per receiving date", async () => {
    const created = await qc.createRecord(
      asActor(employee1),
      recordInput({ receivingDate: "2026-01-05", supplier: "PT Alpha", product: "Shoe" }),
    );
    expect(created.receivingNumber).toBe("RCV-20260105-0002");
  });

  it("keeps createdBy and qcBy separate when an admin assigns QC to an employee", async () => {
    const created = await qc.createRecord(
      asActor(admin),
      recordInput({
        receivingDate: "2026-01-05",
        supplier: "PT Alpha",
        product: "Sandal",
        qcBy: employee2.id,
      }),
    );

    expect(created.receivingNumber).toBe("RCV-20260105-0003");
    expect(created.createdBy).toEqual({ id: admin.id, name: admin.name });
    expect(created.qcBy).toEqual({ id: employee2.id, name: employee2.name });
    expect(created.createdBy.id).not.toBe(created.qcBy?.id);
  });

  it("prevents employees from assigning another employee as QC", async () => {
    const assignOther = await captureAppError(
      qc.createRecord(asActor(employee1), recordInput({ qcBy: employee2.id })),
    );
    expect(assignOther).toMatchObject({ status: 403, code: "FORBIDDEN" });

    const [ownDraft] = (
      await qc.listRecords(asActor(employee1), { search: "RCV-20260105-0001" })
    ).items;
    expect(ownDraft).toBeDefined();
    const detail = await qc.getRecord(asActor(employee1), ownDraft?.id ?? "");
    const reassign = await captureAppError(
      qc.updateRecord(asActor(employee1), detail.id, inputFromDetail(detail, { qcBy: employee2.id })),
    );
    expect(reassign).toMatchObject({ status: 403, code: "FORBIDDEN" });
  });

  it("lets administrators leave QC by empty and validates any assigned QC employee", async () => {
    const unassigned = await qc.createRecord(
      asActor(admin),
      recordInput({ receivingDate: "2026-01-08", supplier: "PT Tanpa QC", product: "Bag" }),
    );
    expect(unassigned.qcBy).toBeNull();
    const assigned = await qc.updateRecord(
      asActor(admin),
      unassigned.id,
      inputFromDetail(unassigned, { qcBy: employee1.id }),
    );
    expect(assigned.qcBy?.id).toBe(employee1.id);
    const cleared = await qc.updateRecord(
      asActor(admin),
      unassigned.id,
      inputFromDetail(assigned, { qcBy: null }),
    );
    expect(cleared.qcBy).toBeNull();
    expect(
      await captureAppError(qc.createRecord(asActor(admin), recordInput({ qcBy: admin.id }))),
    ).toMatchObject({ status: 400, code: "INVALID_QC_ASSIGNEE" });
    expect(
      await captureAppError(qc.createRecord(asActor(admin), recordInput({ qcBy: superAdmin.id }))),
    ).toMatchObject({ status: 400, code: "INVALID_QC_ASSIGNEE" });
    expect(
      await captureAppError(
        qc.createRecord(asActor(admin), recordInput({ qcBy: inactiveEmployee.id })),
      ),
    ).toMatchObject({ status: 400, code: "INVALID_QC_ASSIGNEE" });
    expect(
      await captureAppError(qc.createRecord(asActor(admin), recordInput({ qcBy: "missing-user" }))),
    ).toMatchObject({ status: 400, code: "INVALID_QC_ASSIGNEE" });
  });

  it("lets an admin reassign QC on a draft to another active employee", async () => {
    const created = await qc.createRecord(
      asActor(admin),
      recordInput({ receivingDate: "2026-01-06", qcBy: employee1.id }),
    );
    expect(created.qcBy?.id).toBe(employee1.id);

    const reassigned = await qc.updateRecord(
      asActor(admin),
      created.id,
      inputFromDetail(created, { qcBy: employee2.id }),
    );
    expect(reassigned.createdBy.id).toBe(admin.id);
    expect(reassigned.qcBy?.id).toBe(employee2.id);
  });
});

describe("record visibility", () => {
  it("limits employees to records they created or were assigned as QC", async () => {
    const mine = await qc.createRecord(
      asActor(employee1),
      recordInput({ receivingDate: "2026-01-07", supplier: "PT Beta", product: "Bag" }),
    );
    const forOther = await qc.createRecord(
      asActor(admin),
      recordInput({ receivingDate: "2026-01-07", qcBy: employee2.id }),
    );

    expect(mine.createdBy.id).toBe(employee1.id);

    const otherRecord = await captureAppError(qc.getRecord(asActor(employee1), forOther.id));
    expect(otherRecord).toMatchObject({ status: 404, code: "NOT_FOUND" });
    expect(
      await captureAppError(
        qc.updateRecord(asActor(employee1), forOther.id, inputFromDetail(forOther)),
      ),
    ).toMatchObject({ status: 404 });
    expect(await captureAppError(qc.submitRecord(asActor(employee1), forOther.id))).toMatchObject({
      status: 404,
    });

    // The assigned employee and any administrator can open it.
    const assignedView = await qc.getRecord(asActor(employee2), forOther.id);
    expect(assignedView.permissions).toEqual({ canEdit: true, canSubmit: true, canReopen: false });
    const adminView = await qc.getRecord(asActor(admin2), forOther.id);
    expect(adminView.permissions).toEqual({ canEdit: true, canSubmit: true, canReopen: false });
  });

  it("scopes list results and ignores an employee's qcBy filter for other people", async () => {
    const ownList = await qc.listRecords(asActor(employee1), { pageSize: 100 });
    expect(ownList.items.every((item) => item.createdBy.id === employee1.id || item.qcBy?.id === employee1.id)).toBe(true);
    // The admin-created record reassigned from Ayu to Budi is no longer visible to Ayu.
    expect(ownList.items.some((item) => item.receivingNumber === "RCV-20260106-0001")).toBe(false);
    expect(ownList.items.some((item) => item.receivingNumber === "RCV-20260107-0002")).toBe(false);

    const filteredByOther = await qc.listRecords(asActor(employee1), {
      qcBy: employee2.id,
      pageSize: 100,
    });
    expect(filteredByOther.total).toBe(ownList.total);

    const adminList = await qc.listRecords(asActor(admin2), { pageSize: 100 });
    expect(adminList.total).toBeGreaterThanOrEqual(ownList.total + 1);
    expect(adminList.items.some((item) => item.receivingNumber === "RCV-20260107-0002")).toBe(true);

    const byQc = await qc.listRecords(asActor(admin2), { qcBy: employee2.id, pageSize: 100 });
    expect(byQc.items.every((item) => item.qcBy?.id === employee2.id)).toBe(true);
    expect(byQc.items.some((item) => item.receivingNumber === "RCV-20260107-0002")).toBe(true);

    const search = await qc.listRecords(asActor(admin2), { search: "RCV-20260107-0002" });
    expect(search.total).toBe(1);
    expect(search.items[0]?.receivingNumber).toBe("RCV-20260107-0002");

    const searchAsEmployee = await qc.listRecords(asActor(employee1), { search: "RCV-20260107-0002" });
    expect(searchAsEmployee.total).toBe(0);
  });
});

describe("draft editing, submission validation, read-only state and reopening", () => {
  it("validates all submission rules before a record can be submitted", async () => {
    const draft = await qc.createRecord(
      asActor(employee1),
      recordInput({
        receivingDate: "2026-02-12",
        checks: [],
        totalReceived: 5,
        summary: { passQuantity: 0, reworkQuantity: 0, rejectQuantity: 0 },
        finalDecision: null,
        notes: "",
      }),
    );
    expect(draft.status).toBe("DRAFT");

    const incomplete = await captureAppError(qc.submitRecord(asActor(employee1), draft.id));
    expect(incomplete).toMatchObject({ status: 400, code: "QC_VALIDATION_FAILED" });
    const firstIssues = (incomplete.details?.issues ?? []) as IssueDetail[];
    expect(firstIssues.some((issue) => issue.field === "checks")).toBe(true);
    expect(firstIssues.some((issue) => issue.field === "summary")).toBe(true);
    expect(firstIssues.some((issue) => issue.field === "finalDecision")).toBe(true);

    // A draft may be saved with incomplete data and an ISSUE without a note.
    const blankNoteChecks = PARAMETER_KEYS.map((parameterKey) =>
      parameterKey === "color"
        ? { parameterKey, result: "ISSUE" as const, notes: "   " }
        : { parameterKey, result: "OK" as const },
    );
    const balanced = await qc.updateRecord(
      asActor(employee1),
      draft.id,
      inputFromDetail(draft, {
        checks: blankNoteChecks,
        summary: { passQuantity: 3, reworkQuantity: 1, rejectQuantity: 1 },
        finalDecision: "PARTIAL_PASS",
      }),
    );
    expect(balanced.status).toBe("DRAFT");
    expect(balanced.checks).toHaveLength(PARAMETER_KEYS.length);

    const missingNote = await captureAppError(qc.submitRecord(asActor(employee1), draft.id));
    expect(missingNote).toMatchObject({ status: 400, code: "QC_VALIDATION_FAILED" });
    const noteIssues = (missingNote.details?.issues ?? []) as IssueDetail[];
    expect(noteIssues.some((issue) => issue.field === "checks.color.notes")).toBe(true);

    const stillDraft = await qc.getRecord(asActor(employee1), draft.id);
    expect(stillDraft.status).toBe("DRAFT");

    // Fixing the note makes the record valid for submission.
    const fixedChecks = PARAMETER_KEYS.map((parameterKey) =>
      parameterKey === "color"
        ? { parameterKey, result: "ISSUE" as const, notes: "Uneven dye on two units" }
        : { parameterKey, result: "OK" as const },
    );
    const ready = await qc.updateRecord(
      asActor(employee1),
      draft.id,
      inputFromDetail(balanced, { checks: fixedChecks }),
    );
    clearEmails(ctx);
    const submitted = await qc.submitRecord(asActor(employee1), draft.id);
    expect(submitted.status).toBe("SUBMITTED");
    expect(submitted.submittedAt).not.toBeNull();
    expect(submitted.finalDecision).toBe("PARTIAL_PASS");
    expect(submitted.permissions).toEqual({ canEdit: false, canSubmit: false, canReopen: false });
    expect(ready.supplier).toBe("PT Kulit Nusantara");
    // Submitting your own record sends no notification to yourself.
    expect(ctx.emails).toHaveLength(0);
    const adminView = await qc.getRecord(asActor(admin), draft.id);
    expect(adminView.permissions).toEqual({ canEdit: false, canSubmit: false, canReopen: true });
  });

  it("keeps submitted records read-only for everyone and allows only audited admin reopen", async () => {
    const created = await qc.createRecord(
      asActor(employee1),
      recordInput({ receivingDate: "2026-02-13", supplier: "PT Kulit Nusantara" }),
    );
    const submitted = await qc.submitRecord(asActor(employee1), created.id);
    expect(submitted.status).toBe("SUBMITTED");

    const ownerEdit = await captureAppError(
      qc.updateRecord(
        asActor(employee1),
        created.id,
        inputFromDetail(submitted, { supplier: "Changed" }),
      ),
    );
    expect(ownerEdit).toMatchObject({ status: 403, code: "FORBIDDEN" });
    const adminEdit = await captureAppError(
      qc.updateRecord(
        asActor(admin),
        created.id,
        inputFromDetail(submitted, { supplier: "Changed by admin" }),
      ),
    );
    expect(adminEdit).toMatchObject({ status: 403, code: "FORBIDDEN" });
    expect(await captureAppError(qc.submitRecord(asActor(employee1), created.id))).toMatchObject({
      status: 409,
      code: "RECORD_ALREADY_SUBMITTED",
    });

    expect(
      await captureAppError(qc.reopenRecord(asActor(employee1), created.id, { reason: "Please reopen this record" })),
    ).toMatchObject({ status: 403, code: "FORBIDDEN" });
    expect(
      await captureAppError(qc.reopenRecord(asActor(inactiveAdmin), created.id, { reason: "Please reopen this record" })),
    ).toMatchObject({ status: 403, code: "FORBIDDEN" });
    await expect(qc.reopenRecord(asActor(admin), created.id, { reason: "no" })).rejects.toThrow();

    clearEmails(ctx);
    const reopenReason = "Correct supplier name";
    const reopened = await qc.reopenRecord(asActor(admin), created.id, { reason: reopenReason });
    expect(reopened.status).toBe("REOPENED");
    expect(reopened.submittedAt).toBeNull();
    expect(reopened.permissions).toEqual({ canEdit: true, canSubmit: true, canReopen: false });

    // Reopen notification goes to the employee (creator / QC) and not to the admin actor.
    expect(ctx.emails).toHaveLength(1);
    expect(ctx.emails[0]?.to).toBe(employee1.email);
    expect(ctx.emails[0]?.subject).toContain(created.receivingNumber);
    expect(ctx.emails[0]?.subject.toLowerCase()).toContain("reopen");

    expect(
      await captureAppError(qc.reopenRecord(asActor(admin), created.id, { reason: "Again please" })),
    ).toMatchObject({ status: 409, code: "INVALID_STATUS" });

    const edited = await qc.updateRecord(
      asActor(employee1),
      created.id,
      inputFromDetail(reopened, { supplier: "PT Kulit Nusantara Jaya" }),
    );
    expect(edited.status).toBe("REOPENED");
    expect(edited.supplier).toBe("PT Kulit Nusantara Jaya");

    const resubmitted = await qc.submitRecord(asActor(employee1), created.id);
    expect(resubmitted.status).toBe("SUBMITTED");
    expect(resubmitted.supplier).toBe("PT Kulit Nusantara Jaya");
  });
});

describe("notifications and audit trail", () => {
  it("notifies the assigned employee when an admin submits a record", async () => {
    const created = await qc.createRecord(
      asActor(admin),
      recordInput({ receivingDate: "2026-03-03", qcBy: employee1.id }),
    );
    clearEmails(ctx);
    const submitted = await qc.submitRecord(asActor(admin), created.id);
    expect(submitted.status).toBe("SUBMITTED");

    expect(ctx.emails).toHaveLength(1);
    expect(ctx.emails[0]?.to).toBe(employee1.email);
    expect(ctx.emails[0]?.subject).toContain(created.receivingNumber);
    expect(ctx.emails[0]?.subject.toLowerCase()).toContain("submitted");
    expect(ctx.emails.some((email) => email.to === admin.email)).toBe(false);
  });

  it("notifies the admin creator when an employee submits the record assigned to them", async () => {
    const created = await qc.createRecord(
      asActor(admin),
      recordInput({ receivingDate: "2026-03-04", qcBy: employee1.id }),
    );
    clearEmails(ctx);
    await qc.submitRecord(asActor(employee1), created.id);

    expect(ctx.emails).toHaveLength(1);
    expect(ctx.emails[0]?.to).toBe(admin.email);
    expect(ctx.emails[0]?.subject).toContain(created.receivingNumber);
    // The submitting employee is the actor and is not emailed about their own action.
    expect(ctx.emails.some((email) => email.to === employee1.email)).toBe(false);
  });

  it("records every status transition in the append-only audit log, visible to administrators only", async () => {
    const created = await qc.createRecord(
      asActor(employee1),
      recordInput({ receivingDate: "2026-04-01", supplier: "PT Audit" }),
    );
    await qc.updateRecord(
      asActor(employee1),
      created.id,
      inputFromDetail(created, { notes: "Updated before submission." }),
    );
    await qc.submitRecord(asActor(employee1), created.id);
    await qc.reopenRecord(asActor(admin), created.id, { reason: "Recheck stitching" });
    await qc.submitRecord(asActor(employee1), created.id);

    expect(await captureAppError(qc.getRecordHistory(asActor(employee1), created.id))).toMatchObject({
      status: 403,
    });

    const history = await qc.getRecordHistory(asActor(admin), created.id);
    const actions = history.map((entry) => entry.action);
    expect(actions.filter((action) => action === "qc.created")).toHaveLength(1);
    expect(actions.filter((action) => action === "qc.updated")).toHaveLength(1);
    expect(actions.filter((action) => action === "qc.submitted")).toHaveLength(2);
    expect(actions.filter((action) => action === "qc.reopened")).toHaveLength(1);
    expect(history[0]?.action).toBe("qc.submitted");
    expect(history[history.length - 1]?.action).toBe("qc.created");

    const reopenEntry = history.find((entry) => entry.action === "qc.reopened");
    expect(reopenEntry?.actorId).toBe(admin.id);
    expect(reopenEntry?.oldValue).toMatchObject({ status: "SUBMITTED" });
    expect(reopenEntry?.newValue).toMatchObject({ status: "REOPENED", reason: "Recheck stitching" });

    const submitEntry = history.find(
      (entry) => entry.action === "qc.submitted" && (entry.newValue as { status?: string }).status === "SUBMITTED",
    );
    expect(submitEntry?.newValue).toMatchObject({ finalDecision: "PASS", totalReceived: 10 });
  });
});

describe("record rollback and deletion", () => {
  it("lets an admin roll back an edit, restores the earlier values, keeps the status and writes an audit entry", async () => {
    const created = await qc.createRecord(
      asActor(employee1),
      recordInput({
        receivingDate: "2026-06-01",
        supplier: "PT Asli",
        product: "Dompet Asli",
        notes: "Nilai awal.",
      }),
    );
    const edited = await qc.updateRecord(
      asActor(admin),
      created.id,
      inputFromDetail(created, {
        supplier: "PT Salah",
        product: "Produk Salah",
        notes: "Nilai salah.",
        summary: { passQuantity: 6, reworkQuantity: 4, rejectQuantity: 0 },
        finalDecision: "PARTIAL_PASS",
      }),
    );
    expect(edited.supplier).toBe("PT Salah");
    expect(edited.status).toBe("DRAFT");

    const historyBefore = await qc.getRecordHistory(asActor(admin), created.id);
    const editEntry = historyBefore.find(
      (entry) =>
        entry.action === "qc.updated" &&
        (entry.newValue as { supplier?: string }).supplier === "PT Salah",
    );
    expect(editEntry).toBeDefined();

    const rolledBack = await qc.rollbackRecord(asActor(admin), created.id, {
      auditId: editEntry?.id ?? "",
    });
    expect(rolledBack.supplier).toBe("PT Asli");
    expect(rolledBack.product).toBe("Dompet Asli");
    expect(rolledBack.notes).toBe("Nilai awal.");
    expect(rolledBack.summary).toEqual({ passQuantity: 10, reworkQuantity: 0, rejectQuantity: 0 });
    expect(rolledBack.finalDecision).toBe("PASS");
    expect(rolledBack.checks).toHaveLength(PARAMETER_KEYS.length);
    expect(rolledBack.status).toBe("DRAFT");

    const historyAfter = await qc.getRecordHistory(asActor(admin), created.id);
    const rollbackEntry = historyAfter.find((entry) => entry.action === "qc.rolled_back");
    expect(rollbackEntry).toBeDefined();
    expect(rollbackEntry?.actorId).toBe(admin.id);
    expect(rollbackEntry?.entityType).toBe("qc_record");
    expect(rollbackEntry?.entityId).toBe(created.id);
    expect(rollbackEntry?.oldValue).toMatchObject({ supplier: "PT Salah", product: "Produk Salah" });
    expect(rollbackEntry?.newValue).toMatchObject({
      supplier: "PT Asli",
      product: "Dompet Asli",
      restoredFromAuditId: editEntry?.id,
    });
  });

  it("blocks rollback on a submitted record until an admin reopens it", async () => {
    const created = await qc.createRecord(
      asActor(employee1),
      recordInput({ receivingDate: "2026-06-02", supplier: "PT Submit", product: "Tas" }),
    );
    const edited = await qc.updateRecord(
      asActor(admin),
      created.id,
      inputFromDetail(created, { supplier: "PT Salah Sebelum Submit" }),
    );
    expect(edited.status).toBe("DRAFT");
    const submitted = await qc.submitRecord(asActor(employee1), created.id);
    expect(submitted.status).toBe("SUBMITTED");

    const history = await qc.getRecordHistory(asActor(admin), created.id);
    const editEntry = history.find((entry) => entry.action === "qc.updated");
    expect(
      await captureAppError(
        qc.rollbackRecord(asActor(admin), created.id, { auditId: editEntry?.id ?? "" }),
      ),
    ).toMatchObject({ status: 409, code: "RECORD_LOCKED" });
    const locked = await qc.getRecord(asActor(admin), created.id);
    expect(locked.status).toBe("SUBMITTED");
    expect(locked.supplier).toBe("PT Salah Sebelum Submit");

    await qc.reopenRecord(asActor(admin), created.id, { reason: "Recheck before rollback" });
    const rolledBack = await qc.rollbackRecord(asActor(admin), created.id, {
      auditId: editEntry?.id ?? "",
    });
    expect(rolledBack.supplier).toBe("PT Submit");
    expect(rolledBack.status).toBe("REOPENED");

    const after = await qc.getRecordHistory(asActor(admin), created.id);
    expect(after.some((entry) => entry.action === "qc.rolled_back")).toBe(true);
  });

  it("resolves user names in history and allows a rollback from the rolled-back record", async () => {
    const created = await qc.createRecord(
      asActor(admin),
      recordInput({ receivingDate: "2026-06-02", qcBy: employee1.id }),
    );
    const edited = await qc.updateRecord(
      asActor(admin),
      created.id,
      inputFromDetail(created, { supplier: "PT Diubah", qcBy: employee2.id }),
    );
    expect(edited.qcBy?.id).toBe(employee2.id);
    const history = await qc.getRecordHistory(asActor(admin), created.id);
    const editEntry = history.find((entry) => entry.action === "qc.updated");
    expect(editEntry?.actorName).toBe(admin.name);
    expect(editEntry?.userNames[employee1.id]).toBe(employee1.name);
    expect(editEntry?.userNames[employee2.id]).toBe(employee2.name);

    const rolledBack = await qc.rollbackRecord(asActor(admin), created.id, {
      auditId: editEntry?.id ?? "",
    });
    expect(rolledBack.supplier).toBe("PT Kulit Nusantara");
    expect(rolledBack.qcBy?.id).toBe(employee1.id);

    // Rolling back the same edit twice changes nothing and says so.
    expect(
      await captureAppError(
        qc.rollbackRecord(asActor(admin), created.id, { auditId: editEntry?.id ?? "" }),
      ),
    ).toMatchObject({ status: 409, code: "ROLLBACK_NO_CHANGE" });

    // The rollback entry keeps the edited version as its old snapshot, so an
    // admin can roll the rolled-back record forward to that version again.
    const afterRollback = await qc.getRecordHistory(asActor(admin), created.id);
    const rollbackEntry = afterRollback.find((entry) => entry.action === "qc.rolled_back");
    expect(rollbackEntry?.actorName).toBe(admin.name);
    expect(rollbackEntry?.createdAt).toBeTruthy();
    const restoredAgain = await qc.rollbackRecord(asActor(admin), created.id, {
      auditId: rollbackEntry?.id ?? "",
    });
    expect(restoredAgain.supplier).toBe("PT Diubah");
    expect(restoredAgain.qcBy?.id).toBe(employee2.id);
    expect(restoredAgain.status).toBe("DRAFT");
    const finalHistory = await qc.getRecordHistory(asActor(admin), created.id);
    expect(finalHistory.filter((entry) => entry.action === "qc.rolled_back")).toHaveLength(2);
    expect(finalHistory[0]?.action).toBe("qc.rolled_back");
  });

  it("rejects rollback entries that have no full earlier version", async () => {
    const created = await qc.createRecord(
      asActor(employee1),
      recordInput({ receivingDate: "2026-06-03" }),
    );
    const history = await qc.getRecordHistory(asActor(admin), created.id);
    const createdEntry = history.find((entry) => entry.action === "qc.created");
    expect(
      await captureAppError(
        qc.rollbackRecord(asActor(admin), created.id, { auditId: createdEntry?.id ?? "" }),
      ),
    ).toMatchObject({ status: 400, code: "ROLLBACK_UNAVAILABLE" });
  });

  it("does not let employees roll back or delete records", async () => {
    const created = await qc.createRecord(
      asActor(employee1),
      recordInput({ receivingDate: "2026-06-04", supplier: "PT Milik Karyawan" }),
    );
    await qc.updateRecord(
      asActor(employee1),
      created.id,
      inputFromDetail(created, { supplier: "PT Diubah" }),
    );
    const history = await qc.getRecordHistory(asActor(admin), created.id);
    const editEntry = history.find((entry) => entry.action === "qc.updated");

    expect(
      await captureAppError(
        qc.rollbackRecord(asActor(employee1), created.id, { auditId: editEntry?.id ?? "" }),
      ),
    ).toMatchObject({ status: 403, code: "FORBIDDEN" });
    expect(
      await captureAppError(qc.deleteRecords(asActor(employee1), { ids: [created.id] })),
    ).toMatchObject({ status: 403, code: "FORBIDDEN" });

    // The record still exists with its edited value and no rollback or delete entries.
    const stillThere = await qc.getRecord(asActor(employee1), created.id);
    expect(stillThere.supplier).toBe("PT Diubah");
    const after = await qc.getRecordHistory(asActor(admin), created.id);
    expect(after.some((entry) => entry.action === "qc.rolled_back" || entry.action === "qc.deleted")).toBe(false);
  });

  it("lets an admin delete records and writes an audit entry for each deleted record", async () => {
    const first = await qc.createRecord(
      asActor(employee1),
      recordInput({ receivingDate: "2026-06-05", supplier: "PT Hapus Satu" }),
    );
    const second = await qc.createRecord(
      asActor(admin),
      recordInput({ receivingDate: "2026-06-05", supplier: "PT Hapus Dua" }),
    );

    const result = await qc.deleteRecords(asActor(admin), { ids: [first.id, second.id] });
    expect(result.deleted).toBe(2);

    expect(await captureAppError(qc.getRecord(asActor(admin), first.id))).toMatchObject({
      status: 404,
      code: "NOT_FOUND",
    });
    expect(await captureAppError(qc.getRecord(asActor(admin), second.id))).toMatchObject({
      status: 404,
    });
    const list = await qc.listRecords(asActor(admin), { search: "RCV-20260605", pageSize: 100 });
    expect(list.items.some((item) => item.id === first.id || item.id === second.id)).toBe(false);

    for (const [record, supplier] of [
      [first, "PT Hapus Satu"],
      [second, "PT Hapus Dua"],
    ] as const) {
      const [entry] = await ctx.db
        .select()
        .from(auditLogs)
        .where(
          and(
            eq(auditLogs.entityType, "qc_record"),
            eq(auditLogs.entityId, record.id),
            eq(auditLogs.action, "qc.deleted"),
          ),
        );
      expect(entry).toBeDefined();
      expect(entry?.actorId).toBe(admin.id);
      const oldValue = JSON.parse(entry?.oldValue ?? "{}") as Record<string, unknown>;
      expect(oldValue).toMatchObject({
        receivingNumber: record.receivingNumber,
        supplier,
        totalReceived: 10,
        summary: { passQuantity: 10, reworkQuantity: 0, rejectQuantity: 0 },
      });
      expect(oldValue.checks).toHaveLength(PARAMETER_KEYS.length);
      expect(JSON.parse(entry?.newValue ?? "{}")).toMatchObject({
        deleted: true,
        receivingNumber: record.receivingNumber,
      });
    }
  });
});

describe("inactive accounts", () => {
  it("blocks inactive users from reading or writing QC records", async () => {
    const created = await qc.createRecord(
      asActor(admin),
      recordInput({ receivingDate: "2026-05-05", qcBy: employee1.id }),
    );

    expect(
      await captureAppError(qc.createRecord(asActor(inactiveEmployee), recordInput())),
    ).toMatchObject({ status: 403 });
    expect(await captureAppError(qc.listRecords(asActor(inactiveEmployee), {}))).toMatchObject({
      status: 403,
    });
    expect(await captureAppError(qc.getRecord(asActor(inactiveEmployee), created.id))).toMatchObject({
      status: 403,
    });
    expect(
      await captureAppError(
        qc.updateRecord(asActor(inactiveEmployee), created.id, inputFromDetail(created)),
      ),
    ).toMatchObject({ status: 403 });
  });
});
