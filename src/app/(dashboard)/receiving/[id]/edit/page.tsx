import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getDb } from "@/lib/db/client";
import { requireActor } from "@/lib/auth/session";
import { isAppError } from "@/lib/errors";
import { createQcService } from "@/features/qc/server/qc-service";
import { loadInspectionParameters } from "@/features/settings/server/parameter-service";
import { ReceivingForm } from "@/features/receiving/components/receiving-form";

export const metadata: Metadata = { title: "Edit QC Record" };

export default async function EditReceivingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const actor = await requireActor();
  const { id } = await params;

  let record;
  try {
    record = await createQcService({ db: getDb() }).getRecord(actor, id);
  } catch (error) {
    if (isAppError(error) && (error.status === 404 || error.status === 403)) {
      notFound();
    }
    throw error;
  }

  if (!record.permissions.canEdit) {
    redirect(`/receiving/${record.id}`);
  }

  const parameters = await loadInspectionParameters(getDb());
  return <ReceivingForm actor={actor} mode="edit" record={record} parameters={parameters} />;
}
