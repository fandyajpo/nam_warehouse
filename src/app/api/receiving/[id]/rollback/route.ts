import { getDb } from "@/lib/db/client";
import { handleApi, jsonSuccess } from "@/lib/api/response";
import { requireApiActor } from "@/lib/auth/session";
import { readJsonObject } from "@/lib/api/request";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { createQcService } from "@/features/qc/server/qc-service";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  return handleApi(async () => {
    const actor = await requireApiActor(["ADMIN", "SUPER_ADMIN"]);
    enforceRateLimit(`qc:rollback:${actor.id}`, 30, 60 * 1000);
    const { id } = await context.params;
    const body = await readJsonObject(request);
    const record = await createQcService({ db: getDb() }).rollbackRecord(actor, id, body);
    return jsonSuccess(record);
  });
}
