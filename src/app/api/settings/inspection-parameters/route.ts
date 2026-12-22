import { getDb } from "@/lib/db/client";
import { handleApi, jsonSuccess } from "@/lib/api/response";
import { requireApiActor } from "@/lib/auth/session";
import { readJsonObject } from "@/lib/api/request";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { createParameterService } from "@/features/settings/server/parameter-service";

export const runtime = "nodejs";

export async function PUT(request: Request): Promise<Response> {
  return handleApi(async () => {
    const actor = await requireApiActor(["SUPER_ADMIN"]);
    enforceRateLimit(`settings:parameters:${actor.id}`, 30, 60 * 1000);
    const body = await readJsonObject(request);
    const result = await createParameterService({ db: getDb() }).updateParameters(actor, body);
    return jsonSuccess(result);
  });
}
