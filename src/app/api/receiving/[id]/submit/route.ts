import { getDb } from "@/lib/db/client";
import { handleApi, jsonSuccess } from "@/lib/api/response";
import { requireApiActor } from "@/lib/auth/session";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { createQcService } from "@/features/qc/server/qc-service";

export const runtime = "nodejs";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  return handleApi(async () => {
    const actor = await requireApiActor();
    enforceRateLimit(`qc:submit:${actor.id}`, 60, 60 * 1000);
    const { id } = await context.params;
    const record = await createQcService({ db: getDb() }).submitRecord(actor, id);
    return jsonSuccess(record);
  });
}
