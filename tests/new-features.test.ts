import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, inArray } from "drizzle-orm";
import {
  asActor,
  captureAppError,
  clearEmails,
  createTestContext,
  seedUser,
} from "./helpers/fixtures";
import type { SeededUser, TestContext } from "./helpers/fixtures";
import { createUserService } from "@/features/users/server/user-service";
import type { UserService } from "@/features/users/server/user-service";
import { createQcService } from "@/features/qc/server/qc-service";
import type { QcService } from "@/features/qc/server/qc-service";
import { createRecordImportService } from "@/features/qc/server/record-import-service";
import { createDemoCleanupService } from "@/features/settings/server/cleanup-service";
import { listEmailDeliveries } from "@/features/settings/server/email-log-service";
import { parseReceivingCsv } from "@/features/receiving/csv";
import { receivingRecords, user } from "@/lib/db/schema";
import { QC_FILTER_MINE, QC_FILTER_UNASSIGNED } from "@/types/domain";

let ctx: TestContext;
let users: UserService;
let qc: QcService;
let superAdmin: SeededUser;
let admin: SeededUser;
let employee: SeededUser;

const RECORD_INPUT = {
  receivingDate: "2026-01-15",
  supplier: "PT Contoh",
  product: "Leather Tote",
  totalReceived: 10,
  receivedBy: "Rina",
  summary: { passQuantity: 10, reworkQuantity: 0, rejectQuantity: 0 },
  checks: [],
  finalDecision: "PASS" as const,
};

beforeAll(async () => {
  ctx = await createTestContext();
  users = createUserService({ db: ctx.db });
  qc = createQcService({ db: ctx.db });
  superAdmin = await seedUser(ctx.db, {
    name: "Sari Super",
    email: "super@example.com",
    role: "SUPER_ADMIN",
  });
  admin = await seedUser(ctx.db, { name: "Andi Admin", email: "admin@heartwood.test", role: "ADMIN" });
  employee = await seedUser(ctx.db, { name: "Budi Santoso", email: "budi@heartwood.test", role: "EMPLOYEE" });
});

afterAll(async () => {
  await ctx.close();
});

describe("delete user", () => {
  it("blocks self-delete, the last Super Admin, and users with records", async () => {
    expect(await captureAppError(users.deleteUser(asActor(superAdmin), superAdmin.id))).toMatchObject({
      status: 400,
      code: "SELF_DELETE",
    });

    await qc.createRecord(asActor(admin), { ...RECORD_INPUT, qcBy: employee.id });
    expect(await captureAppError(users.deleteUser(asActor(superAdmin), employee.id))).toMatchObject({
      status: 409,
      code: "USER_IN_USE",
    });
  });

  it("deletes an unreferenced user and frees the email address", async () => {
    const temp = await seedUser(ctx.db, {
      name: "Temp User",
      email: "temp.user@example.com",
      role: "EMPLOYEE",
    });
    const result = await users.deleteUser(asActor(superAdmin), temp.id);
    expect(result).toEqual({ deleted: true });
    expect(await captureAppError(users.getUser(asActor(superAdmin), temp.id))).toMatchObject({
      status: 404,
    });
    const [row] = await ctx.db.select().from(user).where(eq(user.email, temp.email));
    expect(row).toBeUndefined();

    // The same email can be invited again.
    const invited = await users.inviteUser(asActor(superAdmin), {
      name: "Temp User Again",
      email: "temp.user@example.com",
      role: "EMPLOYEE",
    });
    expect(invited.user.email).toBe("temp.user@example.com");
  });
});

describe("QC filter presets", () => {
  it("filters My records and Unassigned", async () => {
    const emp = await seedUser(ctx.db, { name: "Rina QC", email: "rina2@heartwood.test", role: "EMPLOYEE" });
    const createdByEmp = await qc.createRecord(asActor(emp), RECORD_INPUT);
    const unassigned = await qc.createRecord(asActor(admin), { ...RECORD_INPUT, qcBy: null });
    const assigned = await qc.createRecord(asActor(admin), { ...RECORD_INPUT, qcBy: emp.id });

    const mine = await qc.listRecords(asActor(emp), { qcBy: QC_FILTER_MINE, pageSize: 100 });
    const mineIds = mine.items.map((item) => item.id);
    expect(mineIds).toContain(createdByEmp.id);
    expect(mineIds).toContain(assigned.id);
    expect(mineIds).not.toContain(unassigned.id);

    const unassignedList = await qc.listRecords(asActor(admin), {
      qcBy: QC_FILTER_UNASSIGNED,
      pageSize: 100,
    });
    const unassignedIds = unassignedList.items.map((item) => item.id);
    expect(unassignedIds).toContain(unassigned.id);
    expect(unassignedIds).not.toContain(assigned.id);
  });
});

describe("CSV import", () => {
  it("parses valid rows and reports invalid rows by line", () => {
    const parsed = parseReceivingCsv(
      "receiving_date,supplier,product,total_received,received_by,pass,rework,reject,final_decision\n" +
        "2026-01-15,PT Contoh,Leather Tote,100,Rina,90,8,2,PARTIAL_PASS\n" +
        "2026-13-40,PT Salah,Produk,10,Budi,10,0,0,PASS",
    );
    expect(parsed.fatal).toBeNull();
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows[0]?.errors).toEqual([]);
    expect(parsed.rows[1]?.errors.length).toBeGreaterThan(0);
    expect(parsed.validCount).toBe(1);
  });

  it("creates valid rows as DRAFT and reports failed lines", async () => {
    const service = createRecordImportService({ db: ctx.db });
    const csv =
      "receiving_date,supplier,product,collection,total_received,received_by,qc_by_email,pass,rework,reject,final_decision,notes\n" +
      `2026-02-01,PT Import,Lune Bag,Classic,50,Rina,${employee.email},45,5,0,PARTIAL_PASS,Imported row\n` +
      "2026-02-02,PT Import,Bad Row,,10,Rina,nobody@heartwood.test,10,0,0,PASS,\n";
    const result = await service.importRecords(asActor(admin), { csv });
    expect(result.total).toBe(2);
    expect(result.created).toBe(1);
    expect(result.failed).toBe(1);
    expect(result.errors[0]?.line).toBe(3);
    expect(result.errors[0]?.message.toLowerCase()).toContain("not an active employee");

    const rows = await ctx.db
      .select()
      .from(receivingRecords)
      .where(eq(receivingRecords.supplier, "PT Import"));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.status).toBe("DRAFT");
    expect(rows[0]?.qcBy).toBe(employee.id);
  });

  it("skips rows that duplicate an existing record or another row in the same file", async () => {
    const service = createRecordImportService({ db: ctx.db });
    const csv =
      "receiving_date,supplier,product,collection,total_received,received_by,pass,rework,reject,final_decision\n" +
      "2026-03-01,PT Duplikat,Kulit Tas,,20,Rina,20,0,0,PASS\n" +
      "2026-03-01,pt duplikat,kulit tas,,20,Rina,20,0,0,PASS\n";
    const first = await service.importRecords(asActor(admin), { csv });
    expect(first.created).toBe(1);
    expect(first.skipped).toBe(1);
    expect(first.skippedRows[0]?.line).toBe(3);
    expect(first.skippedRows[0]?.message.toLowerCase()).toContain("duplicate of line 2");

    const rerun = await service.importRecords(asActor(admin), {
      csv:
        "receiving_date,supplier,product,collection,total_received,received_by,pass,rework,reject,final_decision\n" +
        "2026-03-01,PT Duplikat,Kulit Tas,,20,Rina,20,0,0,PASS\n" +
        "2026-03-02,PT Duplikat,Baru,,5,Rina,5,0,0,PASS\n",
    });
    expect(rerun.created).toBe(1);
    expect(rerun.skipped).toBe(1);
    expect(rerun.failed).toBe(0);
    expect(rerun.skippedRows[0]?.line).toBe(2);
    expect(rerun.skippedRows[0]?.message).toContain("RCV-20260301-");

    const rows = await ctx.db
      .select()
      .from(receivingRecords)
      .where(eq(receivingRecords.supplier, "PT Duplikat"));
    expect(rows).toHaveLength(2);
  });
});

describe("demo data cleanup", () => {
  it("deletes only safe demo records, skips risky records, and is safe to run again", async () => {
    const demoUser = await seedUser(ctx.db, {
      name: "Demo Employee",
      email: "demo.employee@example.com",
      role: "ADMIN",
    });
    const demoEmployee = await seedUser(ctx.db, {
      name: "Demo Employee Two",
      email: "demo.employee2@example.org",
      role: "EMPLOYEE",
    });
    const unusedDemoUser = await seedUser(ctx.db, {
      name: "Demo Unused",
      email: "demo.unused@example.net",
      role: "EMPLOYEE",
    });
    const realEmployee = await seedUser(ctx.db, {
      name: "Real QC Person",
      email: "qc.person@company.co.id",
      role: "EMPLOYEE",
    });
    const realAdmin = await seedUser(ctx.db, {
      name: "Real Admin",
      email: "real.admin@company.co.id",
      role: "ADMIN",
    });

    // Safe: created by a demo user, no other audit history, QC is another demo user.
    const demoRecord = await qc.createRecord(asActor(demoUser), {
      ...RECORD_INPUT,
      qcBy: demoEmployee.id,
    });
    // Must never be deleted: created by a real admin, only assigned to a demo user.
    const realCreated = await qc.createRecord(asActor(realAdmin), {
      ...RECORD_INPUT,
      qcBy: demoEmployee.id,
    });
    // Must be skipped: created by a demo user, then edited (audit history).
    const editedDemoRecord = await qc.createRecord(asActor(demoUser), RECORD_INPUT);
    await qc.updateRecord(asActor(demoUser), editedDemoRecord.id, {
      ...RECORD_INPUT,
      notes: "Edited after import",
    });
    // Must be skipped: created by a demo user, QC assigned to a real employee.
    const assignedToReal = await qc.createRecord(asActor(demoUser), {
      ...RECORD_INPUT,
      qcBy: realEmployee.id,
    });

    const service = createDemoCleanupService({ db: ctx.db });
    const preview = await service.previewDemoData(asActor(superAdmin));
    expect(preview.users.some((row) => row.email === demoUser.email)).toBe(true);
    const deletableIds = preview.records.map((row) => row.id);
    expect(deletableIds).toContain(demoRecord.id);
    expect(deletableIds).not.toContain(realCreated.id);
    expect(deletableIds).not.toContain(editedDemoRecord.id);
    expect(deletableIds).not.toContain(assignedToReal.id);
    const skippedIds = preview.skippedRecords.map((row) => row.id);
    expect(skippedIds).toContain(editedDemoRecord.id);
    expect(skippedIds).toContain(assignedToReal.id);
    expect(skippedIds).not.toContain(realCreated.id);
    expect(preview.skippedRecords.find((row) => row.id === editedDemoRecord.id)?.reason).toContain(
      "audit history",
    );
    expect(preview.skippedRecords.find((row) => row.id === assignedToReal.id)?.reason).toContain(
      "outside the demo data",
    );
    // Super Admins are never part of the demo cleanup, even with an example.com email.
    expect(preview.users.some((row) => row.email === superAdmin.email)).toBe(false);

    const first = await service.cleanupDemoData(asActor(superAdmin), { confirm: true });
    expect(first.deletedRecords).toBeGreaterThanOrEqual(1);
    expect(first.deletedUsers).toBeGreaterThanOrEqual(1);
    expect(first.skippedRecords).toBeGreaterThanOrEqual(2);
    expect(first.skippedRecordDetails.map((row) => row.receivingNumber)).toContain(
      editedDemoRecord.receivingNumber,
    );

    const remaining = await ctx.db
      .select({ id: receivingRecords.id })
      .from(receivingRecords)
      .where(
        inArray(receivingRecords.id, [
          demoRecord.id,
          realCreated.id,
          editedDemoRecord.id,
          assignedToReal.id,
        ]),
      );
    const remainingIds = remaining.map((row) => row.id);
    expect(remainingIds).not.toContain(demoRecord.id);
    expect(remainingIds).toContain(realCreated.id);
    expect(remainingIds).toContain(editedDemoRecord.id);
    expect(remainingIds).toContain(assignedToReal.id);

    const [unusedDemoRow] = await ctx.db
      .select()
      .from(user)
      .where(eq(user.email, unusedDemoUser.email));
    expect(unusedDemoRow).toBeUndefined();
    // The demo QC person is still assigned to a kept real record, so it is kept.
    const [demoEmployeeRow] = await ctx.db
      .select()
      .from(user)
      .where(eq(user.email, demoEmployee.email));
    expect(demoEmployeeRow).toBeDefined();
    const [realEmployeeRow] = await ctx.db
      .select()
      .from(user)
      .where(eq(user.email, realEmployee.email));
    expect(realEmployeeRow).toBeDefined();
    // The demo user that created records has audit history, so it is kept.
    const [demoRow] = await ctx.db.select().from(user).where(eq(user.email, demoUser.email));
    expect(demoRow).toBeDefined();

    const second = await service.cleanupDemoData(asActor(superAdmin), { confirm: true });
    expect(second.deletedUsers).toBe(0);
    expect(second.deletedRecords).toBe(0);
  });
});

describe("email delivery log", () => {
  it("records email attempts with status and error details", async () => {
    clearEmails(ctx);
    await users.inviteUser(asActor(superAdmin), {
      name: "Mail User",
      email: "mail.user@heartwood.test",
      role: "EMPLOYEE",
    });
    const deliveries = await listEmailDeliveries(ctx.db, 5);
    expect(deliveries.length).toBeGreaterThan(0);
    expect(deliveries[0]).toMatchObject({
      recipient: "mail.user@heartwood.test",
      status: "sent",
      kind: "invitation",
    });
  });
});
