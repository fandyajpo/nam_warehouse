import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getSessionActor } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function AuthLayout({ children }: { children: ReactNode }) {
  const actor = await getSessionActor();
  if (actor) redirect("/dashboard");

  return (
    <div className="flex min-h-dvh bg-paper">
      <aside className="relative hidden w-[44%] max-w-[600px] flex-col justify-between overflow-hidden border-r border-ink bg-ink p-10 text-paper lg:flex">
        <div className="absolute inset-0 grid-paper opacity-[0.14]" aria-hidden />
        <div className="relative flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-[4px] bg-paper text-sm font-black text-ink">
            Q
          </span>
          <span className="font-serif text-xl font-semibold tracking-tight">QCMS</span>
        </div>
        <div className="relative max-w-md">
          <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.2em] text-gold">
            Quality Control Management
          </p>
          <p className="font-serif text-[40px] leading-[1.08] font-medium tracking-[-0.015em] text-balance">
            Every receiving form, inspection, and decision in one operational record.
          </p>
          <div className="mt-8 grid grid-cols-3 gap-3 border-t border-paper/20 pt-5 text-[11px] uppercase tracking-[0.1em] text-paper/65">
            <span>Receiving</span>
            <span>Inspection</span>
            <span>Decision</span>
          </div>
        </div>
        <p className="relative text-xs text-paper/50">Internal company workflow. Authorized accounts only.</p>
      </aside>
      <main className="paper-grain flex flex-1 items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-[400px]">{children}</div>
      </main>
    </div>
  );
}
