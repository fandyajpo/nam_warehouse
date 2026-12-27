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
const MAX_SELECTED_IDS = 200;

export async function GET(request: Request): Promise<Response> {
  try {
    const actor = await requireApiActor();
    enforceRateLimit(`reports:export:${actor.id}`, 60, 60 * 1000);

    const params = searchParamsToObject(new URL(request.url).searchParams);
    const format = params.format;
    if (format !== "xlsx" && format !== "pdf") {
      throw badRequest("Choose an export format: xlsx or pdf.", "INVALID_FORMAT");
    }
    const { format: _format, ids: rawIds, ...filterParams } = params;
    void _format;

    let ids: string[] | undefined;
    if (rawIds) {
      const list = rawIds
        .split(",")
        .map((value) => value.trim())
        .filter((value) => value.length > 0);
      if (list.length > MAX_SELECTED_IDS) {
        throw badRequest(`Select ${MAX_SELECTED_IDS} records or fewer to export.`, "TOO_MANY_RECORDS");
      }
      ids = list;
    }

    const service = createReportService({ db: getDb() });
    // Selected records always export as the records report. Without a
    // selection, administrators export any report type by the current
    // filters, and employees export only the records visible to them.
    const report = ids && ids.length > 0
      ? await service.buildRecordsReport(actor, filterParams, { ids })
      : isAdminRole(actor.role)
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
