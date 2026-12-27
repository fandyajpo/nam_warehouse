"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { apiPost, getApiErrorMessage } from "@/lib/api/client";
import type {
  DemoCleanupPreview,
  DemoCleanupResult,
} from "@/features/settings/server/cleanup-service";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function CleanupDemoCard({ preview }: { preview: DemoCleanupPreview }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<DemoCleanupResult | null>(null);

  const deletableUsers = preview.users.filter((row) => !row.hasAuditHistory);
  const blockedUsers = preview.users.filter((row) => row.hasAuditHistory);
  const hasData = preview.users.length > 0 || preview.records.length > 0 || preview.skippedRecords.length > 0;

  async function confirmCleanup() {
    setPending(true);
    setError(null);
    try {
      const result = await apiPost<DemoCleanupResult>("/api/settings/cleanup-demo", { confirm: true });
      setLastResult(result);
      setOpen(false);
      toast.success(
        `Deleted ${result.deletedRecords} record${result.deletedRecords === 1 ? "" : "s"} and ${result.deletedUsers} user${result.deletedUsers === 1 ? "" : "s"}.` +
          (result.skippedRecords > 0
            ? ` ${result.skippedRecords} record${result.skippedRecords === 1 ? "" : "s"} kept.`
            : ""),
      );
      router.refresh();
    } catch (caught) {
      setError(getApiErrorMessage(caught));
    } finally {
      setPending(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Demo / test data cleanup</CardTitle>
        <CardDescription>
          Finds test users with @example.com, @example.org, @example.net, or .test emails, plus the
          records they created. It deletes a record only when a demo user created it, the record has
          no audit history, and its QC person is not a real user. Risky records are skipped and shown
          below. Super Admins and your own account are never removed. You can run it again safely: it
          reports zero when there is nothing left to clean.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {error ? (
          <Alert variant="error">
            <span>{error}</span>
          </Alert>
        ) : null}
        {lastResult ? (
          <Alert variant={lastResult.skippedUsers > 0 || lastResult.skippedRecords > 0 ? "warning" : "success"}>
            <div>
              <p>
                Last cleanup: {lastResult.deletedRecords} record
                {lastResult.deletedRecords === 1 ? "" : "s"} and {lastResult.deletedUsers} user
                {lastResult.deletedUsers === 1 ? "" : "s"} deleted.
                {lastResult.skippedUsers > 0
                  ? ` ${lastResult.skippedUsers} user${lastResult.skippedUsers === 1 ? "" : "s"} kept.`
                  : ""}
                {lastResult.skippedRecords > 0
                  ? ` ${lastResult.skippedRecords} record${lastResult.skippedRecords === 1 ? "" : "s"} kept.`
                  : ""}
              </p>
              {lastResult.skipped.length > 0 ? (
                <ul className="mt-1 list-disc pl-4 text-xs">
                  {lastResult.skipped.map((item) => (
                    <li key={item.email}>
                      {item.email}: {item.reason}
                    </li>
                  ))}
                </ul>
              ) : null}
              {lastResult.skippedRecordDetails.length > 0 ? (
                <ul className="mt-1 list-disc pl-4 text-xs">
                  {lastResult.skippedRecordDetails.map((item) => (
                    <li key={item.receivingNumber}>
                      {item.receivingNumber}: {item.reason}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </Alert>
        ) : null}

        {!hasData ? (
          <p className="text-sm text-muted">
            No demo users or demo records were found. Nothing to clean up.
          </p>
        ) : (
          <>
            <div className="space-y-2 text-sm">
              <p className="font-semibold text-ink">
                Demo users: {preview.users.length}
                {blockedUsers.length > 0 ? ` (${blockedUsers.length} kept for audit history)` : ""}
              </p>
              <ul className="space-y-1 rounded-[5px] border border-line bg-paper/60 p-3 text-[13px]">
                {preview.users.map((row) => (
                  <li key={row.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      <span className="font-medium text-ink">{row.name}</span>{" "}
                      <span className="text-muted">{row.email}</span>
                    </span>
                    {row.hasAuditHistory ? (
                      <span className="text-[11px] font-semibold text-rework">Kept: has audit history</span>
                    ) : null}
                  </li>
                ))}
              </ul>
              <p className="font-semibold text-ink">
                Records to delete: {preview.records.length}
                {preview.records.length === 500 ? " (first 500 shown)" : ""}
              </p>
              {preview.records.length > 0 ? (
                <ul className="max-h-40 space-y-1 overflow-y-auto rounded-[5px] border border-line bg-paper/60 p-3 font-mono text-[12px]">
                  {preview.records.map((row) => (
                    <li key={row.id}>
                      {row.receivingNumber} · {row.supplier} · {row.product}
                    </li>
                  ))}
                </ul>
              ) : null}
              {preview.skippedRecords.length > 0 ? (
                <>
                  <p className="font-semibold text-ink">
                    Records kept: {preview.skippedRecords.length}
                    {preview.skippedRecords.length === 500 ? " (first 500 shown)" : ""}
                  </p>
                  <ul className="max-h-40 space-y-1 overflow-y-auto rounded-[5px] border border-rework/25 bg-rework-soft/50 p-3 text-[12px] text-[#78350f]">
                    {preview.skippedRecords.map((row) => (
                      <li key={row.id}>
                        {row.receivingNumber} · {row.reason}
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
            </div>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => {
                setError(null);
                setOpen(true);
              }}
              disabled={deletableUsers.length === 0 && preview.records.length === 0}
            >
              <Trash2 />
              Clean up demo data
            </Button>
          </>
        )}
      </CardContent>

      <Dialog open={open} onOpenChange={(next) => (!pending ? setOpen(next) : undefined)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete demo data?</DialogTitle>
            <DialogDescription>
              This permanently deletes {deletableUsers.length} demo user
              {deletableUsers.length === 1 ? "" : "s"} and {preview.records.length} record
              {preview.records.length === 1 ? "" : "s"}. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-3">
            {error ? (
              <Alert variant="error">
                <span>{error}</span>
              </Alert>
            ) : (
              <p className="text-sm leading-relaxed text-ink-soft">
                Each deleted record is written to the audit trail. You can deactivate users instead if you
                only want to block sign-in.
              </p>
            )}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void confirmCleanup()}
              disabled={pending}
            >
              <Trash2 />
              {pending ? "Deleting…" : "Delete demo data"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
