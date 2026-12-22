import { getDb } from "@/lib/db/client";
import { handleApi, jsonSuccess } from "@/lib/api/response";
import { requireApiActor } from "@/lib/auth/session";
import { searchParamsToObject } from "@/lib/api/request";
import { createDashboardService } from "@/features/dashboard/server/dashboard-service";

export const runtime = "nodejs";

export async function GET(request: Request): Promise<Response> {
  return handleApi(async () => {
    const actor = await requireApiActor();
    const query = searchParamsToObject(new URL(request.url).searchParams);
    const data = await createDashboardService({ db: getDb() }).getDashboard(actor, query);
    return jsonSuccess(data);
  });
}
