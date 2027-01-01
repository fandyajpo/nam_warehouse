import type { ReactNode } from "react";

export const dynamic = "force-dynamic";

export default function PrintLayout({ children }: { children: ReactNode }) {
  return <div className="paper-grain min-h-dvh print:bg-white">{children}</div>;
}
