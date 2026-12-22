import { getDb } from "@/lib/db/client";
import { toErrorResponse } from "@/lib/api/response";
import { requireApiActor } from "@/lib/auth/session";
import { searchParamsToObject } from "@/lib/api/request";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { badRequest } from "@/lib/errors";
import { isAdminRole } from "@/lib/permissions";
import { createReportService, reportFilename } from "@/features/reports/server/report-service";
import { renderReportExcel } from "@/features/reports/server/excel-export";
import { renderReportPdf } from "@/features/reports/server/pdf-export";

export const runtime = "nodejs";

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export async function GET(request: Request): Promise<Response> {
  try {
    const actor = await requireApiActor();
    enforceRateLimit(`reports:export:${actor.id}`, 60, 60 * 1000);

    const params = searchParamsToObject(new URL(request.url).searchParams);
    const format = params.format;
    if (format !== "xlsx" && format !== "pdf") {
      throw badRequest("Choose an export format: xlsx or pdf.", "INVALID_FORMAT");
    }
    const { format: _format, ...filterParams } = params;
    void _format;

    const service = createReportService({ db: getDb() });
    // Administrators export any report type. Employees can export only the
    // records visible to them, through the scoped records report.
    const report = isAdminRole(actor.role)
      ? await service.buildReport(actor, filterParams)
      : await service.buildRecordsReport(actor, filterParams);

    const bytes =
      format === "xlsx" ? await renderReportExcel(report) : await renderReportPdf(report);
    const filename = reportFilename(report, format);

    return new Response(bytes, {
      status: 200,
      headers: {
        "Content-Type": format === "xlsx" ? XLSX_MIME : "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}
