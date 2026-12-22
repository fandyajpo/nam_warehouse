import { getDb } from "@/lib/db/client";
import { handleApi, jsonSuccess } from "@/lib/api/response";
import { requireApiActor } from "@/lib/auth/session";
import { readJsonObject, searchParamsToObject } from "@/lib/api/request";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { createQcService } from "@/features/qc/server/qc-service";

export const runtime = "nodejs";

export async function GET(request: Request): Promise<Response> {
  return handleApi(async () => {
    const actor = await requireApiActor();
    const query = searchParamsToObject(new URL(request.url).searchParams);
    const result = await createQcService({ db: getDb() }).listRecords(actor, query);
    return jsonSuccess(result);
  });
}

export async function POST(request: Request): Promise<Response> {
  return handleApi(async () => {
    const actor = await requireApiActor();
    enforceRateLimit(`qc:create:${actor.id}`, 60, 60 * 1000);
    const body = await readJsonObject(request);
    const record = await createQcService({ db: getDb() }).createRecord(actor, body);
    return jsonSuccess(record, 201);
  });
}
