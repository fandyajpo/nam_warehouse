import type { ReactNode } from "react";
import { requireActor } from "@/lib/auth/session";
import { DashboardShell } from "@/components/layout/dashboard-shell";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const actor = await requireActor();
  return <DashboardShell actor={actor}>{children}</DashboardShell>;
}
