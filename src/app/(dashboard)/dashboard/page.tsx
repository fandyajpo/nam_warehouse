import type { Metadata } from "next";
import { requireActor } from "@/lib/auth/session";
import { DashboardView } from "@/features/dashboard/components/dashboard-view";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const actor = await requireActor();
  return <DashboardView actor={actor} />;
}
