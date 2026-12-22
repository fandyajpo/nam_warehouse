import type { Metadata } from "next";
import { getDb } from "@/lib/db/client";
import { requireActor } from "@/lib/auth/session";
import { loadInspectionParameters } from "@/features/settings/server/parameter-service";
import { ReceivingForm } from "@/features/receiving/components/receiving-form";

export const metadata: Metadata = { title: "New QC Record" };
export default async function NewReceivingPage() {
  const actor = await requireActor();
  const parameters = await loadInspectionParameters(getDb());
  return <ReceivingForm actor={actor} mode="create" parameters={parameters} />;
}
