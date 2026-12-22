import { getDb } from "@/lib/db/client";
import { handleApi, jsonSuccess } from "@/lib/api/response";
import { requireApiActor } from "@/lib/auth/session";
import { readJsonObject } from "@/lib/api/request";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { createQcService } from "@/features/qc/server/qc-service";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  return handleApi(async () => {
    const actor = await requireApiActor();
    const { id } = await context.params;
    const record = await createQcService({ db: getDb() }).getRecord(actor, id);
    return jsonSuccess(record);
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  return handleApi(async () => {
    const actor = await requireApiActor();
    enforceRateLimit(`qc:update:${actor.id}`, 120, 60 * 1000);
    const { id } = await context.params;
    const body = await readJsonObject(request);
    const record = await createQcService({ db: getDb() }).updateRecord(actor, id, body);
    return jsonSuccess(record);
  });
}
