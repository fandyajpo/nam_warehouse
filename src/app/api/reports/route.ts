import { getDb } from "@/lib/db/client";
import { handleApi, jsonSuccess } from "@/lib/api/response";
import { requireApiActor } from "@/lib/auth/session";
import { searchParamsToObject } from "@/lib/api/request";
import { createReportService } from "@/features/reports/server/report-service";

export const runtime = "nodejs";

export async function GET(request: Request): Promise<Response> {
  return handleApi(async () => {
    const actor = await requireApiActor(["ADMIN", "SUPER_ADMIN"]);
    const query = searchParamsToObject(new URL(request.url).searchParams);
    const report = await createReportService({ db: getDb() }).buildReport(actor, query);
    return jsonSuccess(report);
  });
}
