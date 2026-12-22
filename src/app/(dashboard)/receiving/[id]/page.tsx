import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDb } from "@/lib/db/client";
import { requireActor } from "@/lib/auth/session";
import { isAppError } from "@/lib/errors";
import { isAdminRole } from "@/lib/permissions";
import { createQcService } from "@/features/qc/server/qc-service";
import type { ReceivingRecordDetail } from "@/features/qc/server/qc-service";
import { loadInspectionParameters } from "@/features/settings/server/parameter-service";
import type { AuditLogEntry } from "@/features/audit/server/audit-service";
import { RecordDetail } from "@/features/receiving/components/record-detail";

export const metadata: Metadata = { title: "QC Record" };

export default async function ReceivingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const actor = await requireActor();
  const { id } = await params;
  const service = createQcService({ db: getDb() });

  let record: ReceivingRecordDetail;
  let history: AuditLogEntry[] | null = null;
  try {
    record = await service.getRecord(actor, id);
    if (isAdminRole(actor.role)) {
      history = await service.getRecordHistory(actor, id);
    }
  } catch (error) {
    if (isAppError(error) && (error.status === 404 || error.status === 403)) {
      notFound();
    }
    throw error;
  }

  const parameters = await loadInspectionParameters(getDb());
  return <RecordDetail actor={actor} record={record} history={history} parameters={parameters} />;
}
