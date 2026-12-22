import { asc } from "drizzle-orm";
import type { Database, DbExecutor } from "@/lib/db/client";
import { inspectionParameters } from "@/lib/db/schema";
import { forbidden } from "@/lib/errors";
import { canAccessSettings } from "@/lib/permissions";
import { updateInspectionParametersSchema } from "@/schemas/settings";
import type { UpdateInspectionParametersInput } from "@/schemas/settings";
import { INSPECTION_PARAMETERS } from "@/features/qc/constants";
import type { InspectionParameter } from "@/features/qc/constants";
import { writeAuditLog } from "@/features/audit/server/audit-service";
import type { Actor, ParameterKey } from "@/types/domain";

const SETTINGS_ENTITY_TYPE = "settings";
const SETTINGS_ENTITY_ID = "inspection_parameters";

const DEFAULT_BY_KEY = new Map<ParameterKey, InspectionParameter>(
  INSPECTION_PARAMETERS.map((parameter) => [parameter.key, parameter]),
);

function orderRows(rows: Array<{ key: ParameterKey; label: string }>): InspectionParameter[] {
  const ordered: InspectionParameter[] = [];
  const seen = new Set<ParameterKey>();

  for (const row of rows) {
    const base = DEFAULT_BY_KEY.get(row.key);
    if (!base || seen.has(base.key)) continue;
    seen.add(base.key);
    ordered.push({ key: base.key, label: row.label, hint: base.hint });
  }
  for (const base of INSPECTION_PARAMETERS) {
    if (!seen.has(base.key)) ordered.push(base);
  }
  return ordered;
}

/**
 * Current inspection parameters: stored labels and order, with the default
 * definition (key, hint) as the source of truth for keys that are not stored.
 */
export async function loadInspectionParameters(executor: DbExecutor): Promise<InspectionParameter[]> {
  const rows = await executor
    .select({ key: inspectionParameters.key, label: inspectionParameters.label })
    .from(inspectionParameters)
    .orderBy(asc(inspectionParameters.position), asc(inspectionParameters.key));
  return orderRows(rows);
}

function snapshot(items: readonly InspectionParameter[]) {
  return items.map((item, index) => ({
    key: item.key,
    label: item.label,
    position: index + 1,
  }));
}

export function createParameterService({ db }: { db: Database }) {
  async function listParameters(): Promise<InspectionParameter[]> {
    return loadInspectionParameters(db);
  }

  async function updateParameters(
    actor: Actor,
    rawInput: UpdateInspectionParametersInput | Record<string, unknown>,
  ): Promise<InspectionParameter[]> {
    if (!actor.isActive) throw forbidden("Your account is inactive.");
    if (!canAccessSettings(actor.role)) {
      throw forbidden("Only a Super Admin can change inspection parameters.");
    }
    const input = updateInspectionParametersSchema.parse(rawInput);

    const current = await loadInspectionParameters(db);
    const next: InspectionParameter[] = input.parameters.map((parameter) => {
      const base = DEFAULT_BY_KEY.get(parameter.key);
      return {
        key: parameter.key,
        label: parameter.label,
        hint: base?.hint ?? "",
      };
    });

    const oldValue = { parameters: snapshot(current) };
    const newValue = { parameters: snapshot(next) };
    if (JSON.stringify(oldValue) === JSON.stringify(newValue)) {
      return current;
    }

    const now = new Date();
    await db.transaction(async (tx) => {
      for (const [index, parameter] of next.entries()) {
        const position = index + 1;
        await tx
          .insert(inspectionParameters)
          .values({ key: parameter.key, label: parameter.label, position, updatedAt: now })
          .onConflictDoUpdate({
            target: inspectionParameters.key,
            set: { label: parameter.label, position, updatedAt: now },
          });
      }
      await writeAuditLog(tx, {
        actorId: actor.id,
        action: "inspection_parameters.updated",
        entityType: SETTINGS_ENTITY_TYPE,
        entityId: SETTINGS_ENTITY_ID,
        oldValue,
        newValue,
      });
    });

    return next;
  }

  return { listParameters, updateParameters };
}

export type ParameterService = ReturnType<typeof createParameterService>;
