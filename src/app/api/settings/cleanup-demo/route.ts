import { getDb } from "@/lib/db/client";
import { handleApi, jsonSuccess } from "@/lib/api/response";
import { requireApiActor } from "@/lib/auth/session";
import { readJsonObject } from "@/lib/api/request";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { createDemoCleanupService } from "@/features/settings/server/cleanup-service";

export const runtime = "nodejs";

export async function POST(request: Request): Promise<Response> {
  return handleApi(async () => {
    const actor = await requireApiActor(["SUPER_ADMIN"]);
    enforceRateLimit(`settings:cleanup-demo:${actor.id}`, 10, 60 * 1000);
    const body = await readJsonObject(request);
    const result = await createDemoCleanupService({ db: getDb() }).cleanupDemoData(actor, body);
    return jsonSuccess(result);
  });
}
