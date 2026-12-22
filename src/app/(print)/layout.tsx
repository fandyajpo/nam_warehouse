import type { ReactNode } from "react";

export const dynamic = "force-dynamic";

export default function PrintLayout({ children }: { children: ReactNode }) {
  return <div className="min-h-dvh bg-paper print:bg-white">{children}</div>;
}
