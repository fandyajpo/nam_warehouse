import type { Metadata } from "next";
import { requirePageActor } from "@/lib/auth/session";
import { ReportsView } from "@/features/reports/components/reports-view";

export const metadata: Metadata = { title: "Reports" };

export default async function ReportsPage() {
  await requirePageActor(["ADMIN", "SUPER_ADMIN"]);
  return <ReportsView />;
}
