import { getDb } from "@/lib/db/client";
import { handleApi, jsonSuccess } from "@/lib/api/response";
import { requireApiActor } from "@/lib/auth/session";
import { createQcService } from "@/features/qc/server/qc-service";

export const runtime = "nodejs";

export async function GET(): Promise<Response> {
  return handleApi(async () => {
    const actor = await requireApiActor();
    const options = await createQcService({ db: getDb() }).getFilterOptions(actor);
    return jsonSuccess(options);
  });
}
