"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CircleHelp } from "lucide-react";
import type { Role } from "@/types/domain";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-1.5 border-t border-line pt-3 first:border-t-0 first:pt-0">
      <h3 className="text-[11px] font-bold uppercase tracking-[0.1em] text-accent">{title}</h3>
      <div className="space-y-1.5 text-[13px] leading-relaxed text-ink-soft">{children}</div>
    </section>
  );
}

export function HelpSheet({ role }: { role: Role }) {
  const [open, setOpen] = useState(false);
  const isAdmin = role === "ADMIN" || role === "SUPER_ADMIN";
  const isSuperAdmin = role === "SUPER_ADMIN";

  useEffect(() => {
    function handleOpen() {
      setOpen(true);
    }
    window.addEventListener("qcms:open-help", handleOpen);
    return () => window.removeEventListener("qcms:open-help", handleOpen);
  }, []);

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="icon"
        onClick={() => setOpen(true)}
        aria-label="How to use QCMS"
        title="How to use QCMS"
      >
        <CircleHelp />
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" aria-describedby={undefined} className="w-[400px] max-w-[92vw]">
          <div className="border-b border-line px-4 py-4 pr-12">
            <SheetTitle className="font-serif text-lg font-semibold text-ink">How to use QCMS</SheetTitle>
            <p className="mt-1 text-xs text-muted">A short guide for daily QC work.</p>
          </div>
          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
            <Section title="Daily steps">
              <ol className="list-decimal space-y-1 pl-4">
                <li>
                  Open{" "}
                  <Link href="/receiving/new" className="font-semibold text-accent underline-offset-2 hover:underline">
                    New QC record
                  </Link>{" "}
                  and fill in the receiving details.
                </li>
                <li>Choose OK or ISSUE for all 10 inspection checks. Add a note for every ISSUE.</li>
                <li>Enter PASS, REWORK, and REJECT quantities, then pick the final decision.</li>
                <li>Submit the record. Submitted records lock until an admin reopens them.</li>
              </ol>
            </Section>
            <Section title="Quantity rules">
              <ul className="list-disc space-y-1 pl-4">
                <li>PASS + REWORK + REJECT must equal Total received.</li>
                <li>PASS: all items passed. PARTIAL PASS: some passed, some rework or reject.</li>
                <li>HOLD: all items need rework. Add a reason in Notes.</li>
                <li>REJECT: no passed items and at least one rejected item.</li>
              </ul>
            </Section>
            <Section title="Statuses">
              <ul className="list-disc space-y-1 pl-4">
                <li>
                  <strong>DRAFT</strong>: still being edited. Not submitted yet.
                </li>
                <li>
                  <strong>SUBMITTED</strong>: finished and locked. An admin can reopen it if a fix is needed.
                </li>
                <li>
                  <strong>REOPENED</strong>: an admin sent it back for correction. Edit and submit again.
                </li>
              </ul>
            </Section>
            <Section title="Find records fast">
              <p>
                Use <strong>My records</strong> and <strong>Unassigned</strong> on the records list. Search by
                receiving number. Tick rows to export or delete many records at once.
              </p>
            </Section>
            {isAdmin ? (
              <>
                <Section title="Reports and exports">
                  <p>
                    Reports show totals, QC records, employees, suppliers, and daily QC. Use the date buttons and
                    filters, then export to Excel or PDF. On a phone, tap the arrow beside a report row to see
                    all columns. Issue notes show as cards on phones.
                  </p>
                </Section>
                <Section title="Importing old records">
                  <p>
                    On the records page, choose <strong>Import CSV</strong>. Download the template, fill it, and
                    import up to 500 rows. Imported records start as DRAFT. Rows that match an existing record
                    are skipped and listed.
                  </p>
                </Section>
              </>
            ) : null}
            {isSuperAdmin ? (
              <Section title="Admin tasks">
                <ul className="list-disc space-y-1 pl-4">
                  <li>Invite users on the Users page. Use Resend invitation if the email does not arrive.</li>
                  <li>Delete a user to free the email address. Users with records or audit history must be deactivated instead.</li>
                  <li>
                    Check <strong>Settings → Email delivery</strong> for the last error and to send a test email.
                  </li>
                  <li>Use <strong>Demo / test data cleanup</strong> in Settings to remove test users and records. It is safe to run again.</li>
                </ul>
              </Section>
            ) : null}
            <Section title="Phones">
              <p>
                Tables hide some columns on small screens. Tap a record to open the full details. On reports, tap
                the arrow beside a row to show every value.
              </p>
            </Section>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
