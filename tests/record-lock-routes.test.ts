import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Actor } from "@/types/domain";
import { PARAMETER_KEYS } from "@/types/domain";
import {
  asActor,
  createTestContext,
  seedUser,
} from "./helpers/fixtures";
import type { SeededUser, TestContext } from "./helpers/fixtures";
import { createQcService } from "@/features/qc/server/qc-service";
import type { QcService, ReceivingRecordDetail } from "@/features/qc/server/qc-service";
import type { Database } from "@/lib/db/client";

const nav = vi.hoisted(() => ({ redirects: [] as string[] }));
const sessionState = vi.hoisted(() => ({ actor: null as Actor | null }));

vi.mock("next/navigation", () => ({
  redirect: (url: string): never => {
    nav.redirects.push(url);
    throw new Error(`NEXT_REDIRECT:${url}`);
  },
  notFound: (): never => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

vi.mock("@/lib/auth/session", () => ({
  requireActor: async (): Promise<Actor> => {
    if (!sessionState.actor) throw new Error("No test actor is set.");
    return sessionState.actor;
  },
  requireApiActor: async (): Promise<Actor> => {
    if (!sessionState.actor) throw new Error("No test actor is set.");
    return sessionState.actor;
  },
}));

vi.mock("@/features/settings/server/parameter-service", () => ({
  loadInspectionParameters: async () => [],
}));

vi.mock("@/features/receiving/components/receiving-form", () => ({
  ReceivingForm: () => null,
}));

import EditReceivingPage from "@/app/(dashboard)/receiving/[id]/edit/page";
import { PATCH } from "@/app/api/receiving/[id]/route";

let ctx: TestContext;
let qc: QcService;
let admin: SeededUser;
let employee: SeededUser;

function allOkChecks() {
  return PARAMETER_KEYS.map((parameterKey) => ({ parameterKey, result: "OK" as const }));
}

function input(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    receivingDate: "2026-07-01",
    supplier: "PT Lock",
    product: "Bag",
    totalReceived: 10,
    receivedBy: "Rina",
    summary: { passQuantity: 10, reworkQuantity: 0, rejectQuantity: 0 },
    checks: allOkChecks(),
    finalDecision: "PASS",
    ...overrides,
  };
}

async function createSubmittedRecord(
  receivingDate: string,
  supplier = "PT Lock",
): Promise<ReceivingRecordDetail> {
  const draft = await qc.createRecord(asActor(employee), input({ receivingDate, supplier }));
  return qc.submitRecord(asActor(employee), draft.id);
}

beforeAll(async () => {
  ctx = await createTestContext();
  // Route handlers and the edit page read the database from the global singleton.
  (globalThis as unknown as { __qcmsDb?: Database }).__qcmsDb = ctx.db;
  qc = createQcService({ db: ctx.db });
  admin = await seedUser(ctx.db, { name: "Andi Admin", email: "admin@example.com", role: "ADMIN" });
  employee = await seedUser(ctx.db, { name: "Ayu Employee", email: "ayu@example.com", role: "EMPLOYEE" });
});

beforeEach(() => {
  nav.redirects.length = 0;
  sessionState.actor = null;
});

afterAll(async () => {
  delete (globalThis as unknown as { __qcmsDb?: Database }).__qcmsDb;
  await ctx.close();
});

describe("submitted record lock on the edit page", () => {
  it("redirects the owner and an admin from the edit page to the record detail page", async () => {
    const submitted = await createSubmittedRecord("2026-07-02");
    expect(submitted.status).toBe("SUBMITTED");

    for (const actor of [employee, admin]) {
      nav.redirects.length = 0;
      sessionState.actor = asActor(actor);

      const error = await EditReceivingPage({
        params: Promise.resolve({ id: submitted.id }),
      }).catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).toContain("NEXT_REDIRECT");
      expect(nav.redirects).toEqual([`/receiving/${submitted.id}`]);
    }
  });
});

describe("submitted record lock on PATCH /api/receiving/[id]", () => {
  it("returns 403 FORBIDDEN for the owner and an admin and leaves the record unchanged", async () => {
    const submitted = await createSubmittedRecord("2026-07-03", "PT Asli");
    expect(submitted.status).toBe("SUBMITTED");

    for (const actor of [employee, admin]) {
      sessionState.actor = asActor(actor);
      const request = new Request(`http://localhost:3000/api/receiving/${submitted.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(input({ receivingDate: submitted.receivingDate, supplier: "Changed" })),
      });

      const response = await PATCH(request, {
        params: Promise.resolve({ id: submitted.id }),
      });
      const body = (await response.json()) as {
        error?: { code?: string; message?: string };
      };

      expect(response.status).toBe(403);
      expect(body.error?.code).toBe("FORBIDDEN");
      expect(body.error?.message).toBe("You cannot edit this QC record.");
    }

    const unchanged = await qc.getRecord(asActor(admin), submitted.id);
    expect(unchanged.status).toBe("SUBMITTED");
    expect(unchanged.supplier).toBe("PT Asli");
  });
});
