import type { Metadata } from "next";
import { Check, Minus } from "lucide-react";
import { requirePageActor } from "@/lib/auth/session";
import {
  canAccessAdminDashboard,
  canAccessReports,
  canAccessSettings,
  canAssignQc,
  canManageUsers,
  canReopenRecords,
  canViewAllRecords,
  isAdminRole,
} from "@/lib/permissions";
import {
  getAppUrl,
  getDatabaseUrl,
  isSmtpConfigured,
} from "@/lib/env";
import { getDb } from "@/lib/db/client";
import { ROLE_META } from "@/features/qc/constants";
import { loadInspectionParameters } from "@/features/settings/server/parameter-service";
import { listEmailDeliveries } from "@/features/settings/server/email-log-service";
import { createDemoCleanupService } from "@/features/settings/server/cleanup-service";
import { describeEmailFailure } from "@/lib/email/status";
import { formatDateTime } from "@/lib/format";
import { InspectionParametersEditor } from "@/features/settings/components/inspection-parameters-editor";
import { EmailDeliveryTools } from "@/features/settings/components/email-delivery-tools";
import { CleanupDemoCard } from "@/features/settings/components/cleanup-demo-card";
import { ROLES } from "@/types/domain";
import type { Role } from "@/types/domain";
import { PageHeader } from "@/components/shared/page-header";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const metadata: Metadata = { title: "Settings" };

interface MatrixRow {
  capability: string;
  check: (role: Role) => boolean;
}

const MATRIX: MatrixRow[] = [
  { capability: "Access dashboard", check: () => true },
  { capability: "View all QC records", check: canViewAllRecords },
  { capability: "Create QC records", check: () => true },
  { capability: "Assign another employee as QC", check: canAssignQc },
  { capability: "Edit own draft / reopened records", check: () => true },
  { capability: "Edit any draft / reopened record", check: (role) => isAdminRole(role) },
  { capability: "Edit submitted records directly", check: () => false },
  { capability: "Reopen submitted records", check: canReopenRecords },
  { capability: "Access admin dashboard & analytics", check: canAccessAdminDashboard },
  { capability: "Access reports & exports", check: canAccessReports },
  { capability: "Manage user accounts & roles", check: canManageUsers },
  { capability: "Access system settings", check: canAccessSettings },
];

function StatusPill({ ok, label }: { ok: boolean; label: string }) {
  return <Badge tone={ok ? "pass" : "hold"}>{label}</Badge>;
}

export default async function SettingsPage() {
  const actor = await requirePageActor(["SUPER_ADMIN"]);
  const db = getDb();
  const [parameters, deliveries, cleanupPreview] = await Promise.all([
    loadInspectionParameters(db),
    listEmailDeliveries(db),
    createDemoCleanupService({ db }).previewDemoData(actor),
  ]);
  const latestDelivery = deliveries[0];

  const smtpReady = isSmtpConfigured();
  const dbUrl = getDatabaseUrl();
  const databaseKind = dbUrl.startsWith("file:") ? "Local libSQL file" : "Turso Cloud (libSQL)";
  const emailFrom = process.env.EMAIL_FROM ?? "Not set";
  const smtpHost = process.env.SMTP_HOST ?? "Not set";

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Administration"
        title="System settings"
        description="View system configuration and email setup, edit the inspection parameter labels and order, and see what each role can do."
      />

      {!smtpReady ? (
        <Alert variant="warning">
          <span>
            <strong>SMTP is not configured.</strong> Account invitations and notifications are created but not
            delivered. Set SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS, and EMAIL_FROM to enable
            email delivery through Sendust.
          </span>
        </Alert>
      ) : latestDelivery && latestDelivery.status !== "sent" ? (
        <Alert variant="error">
          <span>
            <strong>Email delivery is failing.</strong> The last email to {latestDelivery.recipient} was not
            sent at {formatDateTime(latestDelivery.createdAt)}.{" "}
            {describeEmailFailure(latestDelivery.status, latestDelivery.errorCode ?? undefined)}
            {latestDelivery.errorCode ? ` (Error code: ${latestDelivery.errorCode})` : ""} Test the connection
            with the button below, then update the SMTP values in the server environment.
          </span>
        </Alert>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Application</CardTitle>
            <CardDescription>Runtime configuration used by this deployment.</CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="divide-y divide-line text-sm">
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-muted">Application URL</dt>
                <dd className="text-right font-medium text-ink">{getAppUrl()}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-muted">Environment</dt>
                <dd className="text-right font-medium text-ink">{process.env.NODE_ENV ?? "development"}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-muted">Database</dt>
                <dd className="text-right font-medium text-ink">{databaseKind}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-muted">Session lifetime</dt>
                <dd className="text-right font-medium text-ink">8 hours (refreshed hourly)</dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-muted">Invitation / reset link lifetime</dt>
                <dd className="text-right font-medium text-ink">24 hours</dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-muted">Minimum password length</dt>
                <dd className="text-right font-medium text-ink">10 characters</dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        <Card id="email-delivery">
          <CardHeader>
            <CardTitle>Email delivery (Sendust)</CardTitle>
            <CardDescription>Transactional email sent from the server only.</CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="divide-y divide-line text-sm">
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-muted">Delivery status</dt>
                <dd>
                  <StatusPill ok={smtpReady} label={smtpReady ? "Configured" : "Not configured"} />
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-muted">SMTP host</dt>
                <dd className="text-right font-medium text-ink">{smtpHost}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-muted">Sender address</dt>
                <dd className="text-right font-medium text-ink">{emailFrom}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-muted">Transport security</dt>
                <dd className="text-right font-medium text-ink">TLS required (starttls or implicit TLS)</dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-muted">Templates</dt>
                <dd className="text-right font-medium text-ink">
                  Invitation, verification, password reset, QC submitted, QC reopened
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-muted">Secrets</dt>
                <dd className="text-right font-medium text-ink">SMTP password and auth secret stay server-side</dd>
              </div>
            </dl>
            {deliveries.length > 0 ? (
              <div className="mt-4 space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-soft">
                  Recent email attempts
                </p>
                <ul className="divide-y divide-line rounded-[5px] border border-line bg-paper/60 text-[12px]">
                  {deliveries.map((delivery) => (
                    <li key={delivery.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                      <span className="min-w-0">
                        <span className="block truncate font-medium text-ink">{delivery.recipient}</span>
                        <span className="block text-muted">
                          {delivery.kind.replaceAll("_", " ")} · {formatDateTime(delivery.createdAt)}
                          {delivery.errorCode ? ` · ${delivery.errorCode}` : ""}
                        </span>
                      </span>
                      <Badge tone={delivery.status === "sent" ? "pass" : delivery.status === "skipped" ? "hold" : "reject"}>
                        {delivery.status}
                      </Badge>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <div className="mt-4">
              <EmailDeliveryTools defaultEmail={actor.email} />
            </div>
          </CardContent>
        </Card>
      </div>

      <CleanupDemoCard preview={cleanupPreview} />

      <Card>
        <CardHeader>
          <CardTitle>Inspection parameters</CardTitle>
          <CardDescription>
            The ten inspection parameters from the paper QC form. You can change their labels and order. Every
            change is recorded in the audit log.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <InspectionParametersEditor initialParameters={parameters} />
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Role permission matrix</CardTitle>
          <CardDescription>What each role can do. QCMS enforces these rules on every request.</CardDescription>
        </CardHeader>
        <div className="border-t border-line">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Capability</TableHead>
                {ROLES.map((role) => (
                  <TableHead key={role} className="text-center">
                    {ROLE_META[role].label}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {MATRIX.map((row) => (
                <TableRow key={row.capability}>
                  <TableCell className="font-medium">{row.capability}</TableCell>
                  {ROLES.map((role) => {
                    const allowed = row.check(role);
                    return (
                      <TableCell key={role} className="text-center">
                        {allowed ? (
                          <span className="inline-flex size-6 items-center justify-center rounded-[3px] bg-pass-soft text-accent-strong">
                            <Check className="size-3.5" aria-label="Allowed" />
                          </span>
                        ) : (
                          <span className="inline-flex size-6 items-center justify-center rounded-[3px] bg-paper-2 text-muted">
                            <Minus className="size-3.5" aria-label="Not allowed" />
                          </span>
                        )}
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Card>
    </div>
  );
}
