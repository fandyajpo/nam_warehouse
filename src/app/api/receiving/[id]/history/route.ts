import { getDb } from "@/lib/db/client";
import { handleApi, jsonSuccess } from "@/lib/api/response";
import { requireApiActor } from "@/lib/auth/session";
import { createQcService } from "@/features/qc/server/qc-service";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  return handleApi(async () => {
    const actor = await requireApiActor(["ADMIN", "SUPER_ADMIN"]);
    const { id } = await context.params;
    const history = await createQcService({ db: getDb() }).getRecordHistory(actor, id);
    return jsonSuccess(history);
  });
}
