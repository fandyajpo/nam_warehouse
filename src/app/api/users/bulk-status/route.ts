import { getDb } from "@/lib/db/client";
import { handleApi, jsonSuccess } from "@/lib/api/response";
import { requireApiActor } from "@/lib/auth/session";
import { readJsonObject } from "@/lib/api/request";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { createUserService } from "@/features/users/server/user-service";

export const runtime = "nodejs";

export async function POST(request: Request): Promise<Response> {
  return handleApi(async () => {
    const actor = await requireApiActor(["SUPER_ADMIN"]);
    enforceRateLimit(`users:bulk-status:${actor.id}`, 30, 60 * 1000);
    const body = await readJsonObject(request);
    const result = await createUserService({ db: getDb() }).bulkSetActive(actor, body);
    return jsonSuccess(result);
  });
}
