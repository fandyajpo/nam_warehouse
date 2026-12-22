import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import {
  asActor,
  captureAppError,
  createTestContext,
  seedUser,
} from "./helpers/fixtures";
import type { SeededUser, TestContext } from "./helpers/fixtures";
import { createParameterService } from "@/features/settings/server/parameter-service";
import type { ParameterService } from "@/features/settings/server/parameter-service";
import { createQcService } from "@/features/qc/server/qc-service";
import { createReportService } from "@/features/reports/server/report-service";
import { listAuditLogsForEntity } from "@/features/audit/server/audit-service";
import { INSPECTION_PARAMETERS } from "@/features/qc/constants";
import { inspectionParameters } from "@/lib/db/schema";
import { PARAMETER_KEYS } from "@/types/domain";

let ctx: TestContext;
let service: ParameterService;
let superAdmin: SeededUser;
let admin: SeededUser;
let employee: SeededUser;

function defaultPayload() {
  return {
    parameters: INSPECTION_PARAMETERS.map((parameter) => ({
      key: parameter.key,
      label: parameter.label,
    })),
  };
}

async function settingsAudit() {
  return listAuditLogsForEntity(ctx.db, "settings", "inspection_parameters");
}

beforeAll(async () => {
  ctx = await createTestContext();
  service = createParameterService({ db: ctx.db });
  superAdmin = await seedUser(ctx.db, { name: "Sari Super", email: "super@example.com", role: "SUPER_ADMIN" });
  admin = await seedUser(ctx.db, { name: "Andi Admin", email: "admin@example.com", role: "ADMIN" });
  employee = await seedUser(ctx.db, { name: "Ayu Employee", email: "ayu@example.com", role: "EMPLOYEE" });
});

afterAll(async () => {
  await ctx.close();
});

describe("inspection parameter defaults", () => {
  it("returns the ten default parameters in the default order", async () => {
    const parameters = await service.listParameters();
    expect(parameters).toHaveLength(10);
    expect(parameters.map((parameter) => parameter.key)).toEqual([...PARAMETER_KEYS]);
    expect(parameters.map((parameter) => parameter.label)).toEqual(
      INSPECTION_PARAMETERS.map((parameter) => parameter.label),
    );
    expect(parameters[0]?.hint).toBe(INSPECTION_PARAMETERS[0]?.hint);
    expect(await settingsAudit()).toHaveLength(0);
  });
});

describe("updating parameters", () => {
  it("lets a Super Admin rename and reorder parameters and records an audit entry", async () => {
    const base = defaultPayload().parameters;
    const reordered = [
      { key: "color", label: "Shade / Color" },
      { key: "material_leather", label: "Leather Quality" },
      ...base.filter(
        (parameter) => parameter.key !== "color" && parameter.key !== "material_leather",
      ),
    ];

    const updated = await service.updateParameters(asActor(superAdmin), { parameters: reordered });
    expect(updated).toHaveLength(10);
    expect(updated[0]).toMatchObject({ key: "color", label: "Shade / Color" });
    expect(updated[1]).toMatchObject({ key: "material_leather", label: "Leather Quality" });
    expect(updated[2]?.key).toBe("size_dimension");
    // Hints stay attached to the fixed key, not to the new position.
    expect(updated[0]?.hint).toBe(
      INSPECTION_PARAMETERS.find((parameter) => parameter.key === "color")?.hint,
    );

    const stored = await service.listParameters();
    expect(stored).toEqual(updated);

    const rows = await ctx.db.select().from(inspectionParameters);
    expect(rows).toHaveLength(10);
    const colorRow = rows.find((row) => row.key === "color");
    expect(colorRow).toMatchObject({ label: "Shade / Color", position: 1 });

    const audit = await settingsAudit();
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({
      action: "inspection_parameters.updated",
      entityType: "settings",
      entityId: "inspection_parameters",
      actorId: superAdmin.id,
    });
    const oldValue = audit[0]?.oldValue as {
      parameters: Array<{ key: string; label: string; position: number }>;
    };
    expect(oldValue.parameters).toHaveLength(10);
    expect(oldValue.parameters[0]).toEqual({
      key: "material_leather",
      label: "Material / Leather",
      position: 1,
    });
    expect(oldValue.parameters[1]).toEqual({ key: "color", label: "Color", position: 2 });

    const newValue = audit[0]?.newValue as {
      parameters: Array<{ key: string; label: string; position: number }>;
    };
    expect(newValue.parameters[0]).toEqual({ key: "color", label: "Shade / Color", position: 1 });
    expect(newValue.parameters[1]).toEqual({
      key: "material_leather",
      label: "Leather Quality",
      position: 2,
    });
    expect(newValue.parameters).toHaveLength(10);
  });

  it("trims labels and writes no audit entry when nothing changes", async () => {
    const current = await service.listParameters();
    const payload = {
      parameters: current.map((parameter) => ({
        key: parameter.key,
        label: `  ${parameter.label}  `,
      })),
    };

    const result = await service.updateParameters(asActor(superAdmin), payload);
    expect(result).toEqual(current);
    expect(await settingsAudit()).toHaveLength(1);
  });

  it("rejects invalid input and leaves stored parameters unchanged", async () => {
    const before = await service.listParameters();
    const base = defaultPayload().parameters;

    // Duplicate label, differing only by letter case.
    const duplicateLabel = base.map((parameter) =>
      parameter.key === "color" ? { ...parameter, label: "material / leather" } : parameter,
    );
    await expect(
      service.updateParameters(asActor(superAdmin), { parameters: duplicateLabel }),
    ).rejects.toThrow();

    // Too short and too long labels.
    const tooShort = base.map((parameter) =>
      parameter.key === "color" ? { ...parameter, label: " A " } : parameter,
    );
    await expect(
      service.updateParameters(asActor(superAdmin), { parameters: tooShort }),
    ).rejects.toThrow();
    const tooLong = base.map((parameter) =>
      parameter.key === "color" ? { ...parameter, label: "x".repeat(81) } : parameter,
    );
    await expect(
      service.updateParameters(asActor(superAdmin), { parameters: tooLong }),
    ).rejects.toThrow();

    // Missing parameter (only nine entries).
    await expect(
      service.updateParameters(asActor(superAdmin), { parameters: base.slice(0, 9) }),
    ).rejects.toThrow();

    // Duplicate key with ten entries (color replaced by a second material_leather).
    const duplicateKey = base.map((parameter, index) =>
      index === 1 ? { ...parameter, key: base[0]?.key } : parameter,
    );
    await expect(
      service.updateParameters(asActor(superAdmin), { parameters: duplicateKey }),
    ).rejects.toThrow();

    // Unknown parameter key.
    const unknownKey = base.map((parameter) =>
      parameter.key === "color" ? { ...parameter, key: "unknown_parameter" } : parameter,
    );
    await expect(
      service.updateParameters(asActor(superAdmin), { parameters: unknownKey }),
    ).rejects.toThrow();

    expect(await service.listParameters()).toEqual(before);
    expect(await settingsAudit()).toHaveLength(1);
  });

  it("enforces the label and position limits in the database as well", async () => {
    await expect(
      ctx.db
        .update(inspectionParameters)
        .set({ label: "X" })
        .where(eq(inspectionParameters.key, "mold_moisture")),
    ).rejects.toThrow();
    await expect(
      ctx.db
        .update(inspectionParameters)
        .set({ position: 11 })
        .where(eq(inspectionParameters.key, "mold_moisture")),
    ).rejects.toThrow();
  });

  it("forbids Admins, Employees and inactive accounts from changing parameters", async () => {
    const before = await service.listParameters();
    const payload = defaultPayload();

    for (const actor of [asActor(admin), asActor(employee), { ...asActor(superAdmin), isActive: false }]) {
      expect(await captureAppError(service.updateParameters(actor, payload))).toMatchObject({
        status: 403,
        code: "FORBIDDEN",
      });
    }

    expect(await service.listParameters()).toEqual(before);
    expect(await settingsAudit()).toHaveLength(1);
  });
});

describe("saved parameters in reports", () => {
  it("uses the saved label in inspection issue notes", async () => {
    const qc = createQcService({ db: ctx.db });
    const reports = createReportService({ db: ctx.db });

    await qc.createRecord(asActor(employee), {
      receivingDate: "2026-06-01",
      supplier: "PT Warna",
      product: "Tas Kulit",
      collection: "Uji",
      totalReceived: 4,
      receivedBy: "Rina",
      notes: "Issue note label check.",
      summary: { passQuantity: 4, reworkQuantity: 0, rejectQuantity: 0 },
      checks: PARAMETER_KEYS.map((key) =>
        key === "color"
          ? { parameterKey: key, result: "ISSUE", notes: "Uneven shade" }
          : { parameterKey: key, result: "OK" },
      ),
      finalDecision: "PASS",
    });

    const report = await reports.buildReport(asActor(admin), { type: "records" });
    expect(report.issueNotes).toContainEqual({
      receivingNumber: "RCV-20260601-0001",
      parameter: "Shade / Color",
      notes: "Uneven shade",
    });
    expect(report.table.rows[0]?.issues).toBe(1);
  });
});
