import { getDb } from "@/lib/db/client";
import { toErrorResponse } from "@/lib/api/response";
import { requireApiActor } from "@/lib/auth/session";
import { searchParamsToObject } from "@/lib/api/request";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { badRequest } from "@/lib/errors";
import { createUserService } from "@/features/users/server/user-service";
import { renderUsersExcel, renderUsersPdf, usersExportFilename } from "@/features/users/server/user-export";

export const runtime = "nodejs";

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export async function GET(request: Request): Promise<Response> {
  try {
    const actor = await requireApiActor(["SUPER_ADMIN"]);
    enforceRateLimit(`users:export:${actor.id}`, 60, 60 * 1000);

    const params = searchParamsToObject(new URL(request.url).searchParams);
    const format = params.format;
    if (format !== "xlsx" && format !== "pdf") {
      throw badRequest("Choose an export format: xlsx or pdf.", "INVALID_FORMAT");
    }
    const { format: _format, ...filterParams } = params;
    void _format;

    const data = await createUserService({ db: getDb() }).exportUsers(actor, filterParams);
    const bytes = format === "xlsx" ? await renderUsersExcel(data) : await renderUsersPdf(data);

    return new Response(bytes, {
      status: 200,
      headers: {
        "Content-Type": format === "xlsx" ? XLSX_MIME : "application/pdf",
        "Content-Disposition": `attachment; filename="${usersExportFilename(format)}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
