import type { Metadata } from "next";
import { requireActor } from "@/lib/auth/session";
import { ReceivingList } from "@/features/receiving/components/receiving-list";

export const metadata: Metadata = { title: "Receiving / QC Records" };

export default async function ReceivingPage() {
  const actor = await requireActor();
  return <ReceivingList actor={actor} />;
}
