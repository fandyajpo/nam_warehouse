import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import {
  asActor,
  captureAppError,
  clearEmails,
  createTestContext,
  seedUser,
  TEST_APP_URL,
} from "./helpers/fixtures";
import type { SeededUser, TestContext } from "./helpers/fixtures";
import { createUserService } from "@/features/users/server/user-service";
import type { UserService } from "@/features/users/server/user-service";
import { listAuditLogsForEntity } from "@/features/audit/server/audit-service";
import { account, session, user, verification } from "@/lib/db/schema";

let ctx: TestContext;
let service: UserService;
let superAdmin: SeededUser;
let admin: SeededUser;
let employee: SeededUser;
let inactiveEmployee: SeededUser;

const RESET_PREFIX = "reset-password:";

async function resetTokensFor(userId: string): Promise<string[]> {
  const rows = await ctx.db
    .select()
    .from(verification)
    .where(eq(verification.value, userId));
  return rows
    .filter((row) => row.identifier.startsWith(RESET_PREFIX))
    .map((row) => row.identifier.slice(RESET_PREFIX.length));
}

beforeAll(async () => {
  ctx = await createTestContext();
  service = createUserService({ db: ctx.db });
  superAdmin = await seedUser(ctx.db, { name: "Sari Super", email: "super@example.com", role: "SUPER_ADMIN" });
  admin = await seedUser(ctx.db, { name: "Andi Admin", email: "admin@example.com", role: "ADMIN" });
  employee = await seedUser(ctx.db, { name: "Budi Santoso", email: "budi@example.com", role: "EMPLOYEE" });
  inactiveEmployee = await seedUser(ctx.db, {
    name: "Citra Inactive",
    email: "citra@example.com",
    role: "EMPLOYEE",
    isActive: false,
  });
});

afterAll(async () => {
  await ctx.close();
});

describe("user management authorization", () => {
  it("blocks Admin and Employee accounts from user management endpoints", async () => {
    const input = { name: "Nadia Putri", email: "nadia@example.com", role: "EMPLOYEE" };

    for (const actor of [asActor(admin), asActor(employee)]) {
      expect(await captureAppError(service.inviteUser(actor, input))).toMatchObject({
        status: 403,
        code: "FORBIDDEN",
      });
      expect(await captureAppError(service.listUsers(actor, {}))).toMatchObject({ status: 403 });
      expect(
        await captureAppError(service.updateUser(actor, employee.id, { isActive: false })),
      ).toMatchObject({ status: 403 });
      expect(await captureAppError(service.requestCredentialReset(actor, employee.id))).toMatchObject({
        status: 403,
      });
    }
  });

  it("lets administrators list active employees but blocks employees from the directory", async () => {
    const forAdmin = await service.listActiveEmployees(asActor(admin));
    expect(forAdmin.length).toBeGreaterThan(0);
    expect(await captureAppError(service.listActiveEmployees(asActor(employee)))).toMatchObject({
      status: 403,
    });
  });

  it("blocks inactive Super Admin actors", async () => {
    const inactiveSuperAdmin = { ...asActor(superAdmin), isActive: false };
    expect(await captureAppError(service.listUsers(inactiveSuperAdmin, {}))).toMatchObject({
      status: 403,
    });
    expect(
      await captureAppError(
        service.inviteUser(inactiveSuperAdmin, {
          name: "Nadia Putri",
          email: "nadia@example.com",
          role: "EMPLOYEE",
        }),
      ),
    ).toMatchObject({ status: 403 });
  });
});

describe("inviting users", () => {
  it("creates the account with a secure password-set link and no known password", async () => {
    clearEmails(ctx);
    const result = await service.inviteUser(asActor(superAdmin), {
      name: "Nadia Putri",
      email: "Nadia@Example.com",
      role: "EMPLOYEE",
    });

    expect(result.user).toMatchObject({
      name: "Nadia Putri",
      email: "nadia@example.com",
      role: "EMPLOYEE",
      isActive: true,
      mustSetPassword: true,
    });
    expect("password" in (result.user as unknown as Record<string, unknown>)).toBe(false);
    expect(result.inviteEmailStatus).toBe("sent");

    const [createdRow] = await ctx.db.select().from(user).where(eq(user.id, result.user.id));
    expect(createdRow?.email).toBe("nadia@example.com");

    const [accountRow] = await ctx.db.select().from(account).where(eq(account.userId, result.user.id));
    expect(accountRow?.providerId).toBe("credential");
    expect(accountRow?.password).toBeTruthy();
    expect(accountRow?.password).not.toBe("Correct-Horse-42");

    const tokens = await resetTokensFor(result.user.id);
    expect(tokens).toHaveLength(1);
    const token = tokens[0] ?? "";
    expect(token.length).toBeGreaterThan(20);

    const verificationRows = await ctx.db
      .select()
      .from(verification)
      .where(eq(verification.value, result.user.id));
    const expiresAt = verificationRows[0]?.expiresAt.getTime() ?? 0;
    const hoursValid = (expiresAt - Date.now()) / (60 * 60 * 1000);
    expect(hoursValid).toBeGreaterThan(23);
    expect(hoursValid).toBeLessThanOrEqual(24);

    expect(ctx.emails).toHaveLength(1);
    const email = ctx.emails[0];
    expect(email?.to).toBe("nadia@example.com");
    expect(email?.subject).toMatch(/QCMS/i);
    expect(`${email?.text ?? ""}\n${email?.html ?? ""}`).toContain(
      `${TEST_APP_URL}/reset-password?token=`,
    );
    expect(`${email?.text ?? ""}\n${email?.html ?? ""}`).toContain(token);

    const audit = await listAuditLogsForEntity(ctx.db, "user", result.user.id);
    expect(audit.map((entry) => entry.action)).toContain("user.created");
    expect(audit[0]?.actorId).toBe(superAdmin.id);
  });

  it("rejects duplicate emails, invalid input and attempts to invite a Super Admin", async () => {
    expect(
      await captureAppError(
        service.inviteUser(asActor(superAdmin), {
          name: "Nadia Again",
          email: "nadia@example.com",
          role: "ADMIN",
        }),
      ),
    ).toMatchObject({ status: 409, code: "EMAIL_IN_USE" });

    await expect(
      service.inviteUser(asActor(superAdmin), {
        name: "Too Powerful",
        email: "power@example.com",
        role: "SUPER_ADMIN",
      }),
    ).rejects.toThrow();

    await expect(
      service.inviteUser(asActor(superAdmin), {
        name: "Bad Email",
        email: "not-an-email",
        role: "EMPLOYEE",
      }),
    ).rejects.toThrow();
  });
});

describe("listing users", () => {
  it("supports search, role and status filters with pagination", async () => {
    const all = await service.listUsers(asActor(superAdmin), { pageSize: 5 });
    expect(all.total).toBe(5);
    expect(all.totalPages).toBe(1);
    expect(all.items).toHaveLength(5);

    const byRole = await service.listUsers(asActor(superAdmin), { role: "EMPLOYEE" });
    expect(byRole.items.map((item) => item.email).sort()).toEqual([
      "budi@example.com",
      "citra@example.com",
      "nadia@example.com",
    ]);

    const active = await service.listUsers(asActor(superAdmin), { status: "active" });
    expect(active.items.every((item) => item.isActive)).toBe(true);
    expect(active.total).toBe(4);

    const inactive = await service.listUsers(asActor(superAdmin), { status: "inactive" });
    expect(inactive.items.map((item) => item.email)).toEqual(["citra@example.com"]);

    const searched = await service.listUsers(asActor(superAdmin), { search: "nadia" });
    expect(searched.items.map((item) => item.name)).toEqual(["Nadia Putri"]);

    const sorted = await service.listUsers(asActor(superAdmin), { sortBy: "name", sortOrder: "asc" });
    expect(sorted.items[0]?.name).toBe("Andi Admin");

    const unavailable = await service.listUsers(asActor(superAdmin), { page: 2 });
    expect(unavailable.items).toHaveLength(0);
    expect(unavailable.total).toBe(5);
  });

  it("gets a single user and hides missing users", async () => {
    const fetched = await service.getUser(asActor(superAdmin), employee.id);
    expect(fetched.email).toBe("budi@example.com");
    expect(await captureAppError(service.getUser(asActor(superAdmin), "missing-id"))).toMatchObject({
      status: 404,
    });
  });
});

describe("listActiveEmployees", () => {
  it("returns only active EMPLOYEE accounts for administrators", async () => {
    const employees = await service.listActiveEmployees(asActor(admin));
    expect(employees.map((item) => item.name)).toEqual(["Budi Santoso", "Nadia Putri"]);
    expect(employees.some((item) => item.email === "admin@example.com")).toBe(false);
    expect(employees.some((item) => item.id === inactiveEmployee.id)).toBe(false);
  });
});

describe("updating users", () => {
  it("changes roles with audit entries and blocks self privilege changes", async () => {
    const rudi = await seedUser(ctx.db, { name: "Rudi Employee", email: "rudi@example.com", role: "EMPLOYEE" });

    const promoted = await service.updateUser(asActor(superAdmin), rudi.id, { role: "ADMIN" });
    expect(promoted.role).toBe("ADMIN");
    const audit = await listAuditLogsForEntity(ctx.db, "user", rudi.id);
    expect(audit[0]).toMatchObject({ action: "user.role_changed", actorId: superAdmin.id });
    expect(audit[0]?.oldValue).toEqual({ role: "EMPLOYEE" });
    expect(audit[0]?.newValue).toEqual({ role: "ADMIN" });

    expect(
      await captureAppError(service.updateUser(asActor(superAdmin), superAdmin.id, { role: "ADMIN" })),
    ).toMatchObject({ status: 403 });
    expect(
      await captureAppError(service.updateUser(asActor(superAdmin), superAdmin.id, { isActive: false })),
    ).toMatchObject({ status: 403 });

    const renamedSelf = await service.updateUser(asActor(superAdmin), superAdmin.id, {
      name: "Sari Superadmin",
    });
    expect(renamedSelf.name).toBe("Sari Superadmin");

    expect(
      await captureAppError(service.updateUser(asActor(admin), rudi.id, { role: "EMPLOYEE" })),
    ).toMatchObject({ status: 403 });
    expect(
      await captureAppError(service.updateUser(asActor(superAdmin), "missing-id", { name: "Nobody" })),
    ).toMatchObject({ status: 404 });
    await expect(service.updateUser(asActor(superAdmin), rudi.id, {})).rejects.toThrow();
  });

  it("deactivation revokes every session and is audited; reactivation restores access", async () => {
    const tono = await seedUser(ctx.db, { name: "Tono Employee", email: "tono@example.com", role: "EMPLOYEE" });
    const now = new Date();
    for (let index = 0; index < 2; index += 1) {
      await ctx.db.insert(session).values({
        id: randomUUID(),
        token: `token-${randomUUID()}`,
        userId: tono.id,
        expiresAt: new Date(now.getTime() + 60 * 60 * 1000),
        createdAt: now,
        updatedAt: now,
        ipAddress: null,
        userAgent: null,
      });
    }
    expect(await ctx.db.select().from(session).where(eq(session.userId, tono.id))).toHaveLength(2);

    const deactivated = await service.updateUser(asActor(superAdmin), tono.id, { isActive: false });
    expect(deactivated.isActive).toBe(false);
    expect(await ctx.db.select().from(session).where(eq(session.userId, tono.id))).toHaveLength(0);

    const audit = await listAuditLogsForEntity(ctx.db, "user", tono.id);
    expect(audit[0]).toMatchObject({ action: "user.deactivated" });

    const reactivated = await service.updateUser(asActor(superAdmin), tono.id, { isActive: true });
    expect(reactivated.isActive).toBe(true);
    const auditAfter = await listAuditLogsForEntity(ctx.db, "user", tono.id);
    expect(auditAfter.map((entry) => entry.action)).toContain("user.activated");

    const activeEmployees = await service.listActiveEmployees(asActor(admin));
    expect(activeEmployees.some((item) => item.id === tono.id)).toBe(true);
  });
});

describe("credential reset requests", () => {
  it("issues a fresh single-use link, invalidates the old one, and audits the request", async () => {
    clearEmails(ctx);
    const invited = await service.inviteUser(asActor(superAdmin), {
      name: "Maya Sari",
      email: "maya@example.com",
      role: "ADMIN",
    });
    const firstToken = (await resetTokensFor(invited.user.id))[0] ?? "";
    expect(firstToken).not.toBe("");

    clearEmails(ctx);
    const result = await service.requestCredentialReset(asActor(superAdmin), invited.user.id);
    expect(result.emailStatus).toBe("sent");
    expect(ctx.emails).toHaveLength(1);

    const tokens = await resetTokensFor(invited.user.id);
    expect(tokens).toHaveLength(1);
    expect(tokens[0]).not.toBe(firstToken);
    const freshToken = tokens[0] ?? "";
    expect(ctx.emails[0]?.html).toContain(freshToken);

    const audit = await listAuditLogsForEntity(ctx.db, "user", invited.user.id);
    expect(audit[0]?.action).toBe("user.credentials_reset_requested");
  });

  it("refuses inactive accounts and missing users; sends nothing for them", async () => {
    clearEmails(ctx);
    expect(
      await captureAppError(service.requestCredentialReset(asActor(superAdmin), inactiveEmployee.id)),
    ).toMatchObject({ status: 400, code: "ACCOUNT_INACTIVE" });
    expect(ctx.emails).toHaveLength(0);

    expect(
      await captureAppError(service.requestCredentialReset(asActor(superAdmin), "missing-id")),
    ).toMatchObject({ status: 404 });
  });

  it("sends an invitation template while the user has not set a password, then a reset template", async () => {
    clearEmails(ctx);
    const invited = await service.inviteUser(asActor(superAdmin), {
      name: "Yoga Pratama",
      email: "yoga@example.com",
      role: "EMPLOYEE",
    });
    const invitationSubject = ctx.emails[0]?.subject ?? "";
    expect(invitationSubject.toLowerCase()).toContain("invit");

    await ctx.db
      .update(user)
      .set({ mustSetPassword: false })
      .where(eq(user.id, invited.user.id));

    clearEmails(ctx);
    await service.requestCredentialReset(asActor(superAdmin), invited.user.id);
    const resetSubject = ctx.emails[0]?.subject ?? "";
    expect(resetSubject.toLowerCase()).not.toContain("invit");
    expect(resetSubject.toLowerCase()).toMatch(/password|reset/);
  });
});
