import { getAppUrl } from "@/lib/env";
import type { Actor, FinalDecision } from "@/types/domain";
import { FINAL_DECISION_META } from "@/features/qc/constants";
import {
  buildInvitationEmail,
  buildPasswordResetEmail,
  buildQcReopenedEmail,
  buildQcSubmittedEmail,
  buildVerificationEmail,
} from "./templates";
import { getMailer } from "./mailer";
import type { EmailDeliveryResult } from "./mailer";

export { sendustMailer, getMailer, setMailerForTests } from "./mailer";
export type { Mailer, OutgoingEmail, EmailDeliveryResult } from "./mailer";

export const INVITE_AND_RESET_EXPIRY_HOURS = 24;

function recordLink(recordId: string): string {
  return `${getAppUrl()}/receiving/${recordId}`;
}

function logDevLink(kind: string, email: string, url: string, result: EmailDeliveryResult): void {
  if (result.status === "skipped" && process.env.NODE_ENV !== "production") {
    console.info(`[email] ${kind} for ${email} was not sent (SMTP not configured). Link: ${url}`);
  }
}

export async function sendTestEmail(input: { to: string; appUrl: string }): Promise<EmailDeliveryResult> {
  const subject = "QCMS test email";
  const text = `This is a test email from QCMS.\n\nIf you can read this, email delivery works.\n\nApp URL: ${input.appUrl}`;
  const html = `<p>This is a test email from QCMS.</p><p>If you can read this, email delivery works.</p><p>App URL: ${input.appUrl}</p>`;
  return getMailer().send({ to: input.to, subject, html, text });
}

export async function sendPasswordResetEmail(input: {
  name: string;
  email: string;
  url: string;
}): Promise<EmailDeliveryResult> {
  const template = buildPasswordResetEmail({
    name: input.name,
    url: input.url,
    expiresInHours: INVITE_AND_RESET_EXPIRY_HOURS,
  });
  const result = await getMailer().send({ to: input.email, ...template });
  logDevLink("password reset", input.email, input.url, result);
  return result;
}

export async function sendInvitationEmail(input: {
  name: string;
  email: string;
  roleLabel: string;
  url: string;
}): Promise<EmailDeliveryResult> {
  const template = buildInvitationEmail({
    name: input.name,
    roleLabel: input.roleLabel,
    url: input.url,
    expiresInHours: INVITE_AND_RESET_EXPIRY_HOURS,
  });
  const result = await getMailer().send({ to: input.email, ...template });
  logDevLink("invitation", input.email, input.url, result);
  return result;
}

export async function sendVerificationEmail(input: {
  name: string;
  email: string;
  url: string;
}): Promise<EmailDeliveryResult> {
  const template = buildVerificationEmail({ name: input.name, url: input.url });
  const result = await getMailer().send({ to: input.email, ...template });
  logDevLink("email verification", input.email, input.url, result);
  return result;
}

export interface QcNotificationInput {
  recordId: string;
  receivingNumber: string;
  supplier: string;
  product: string;
  finalDecision: FinalDecision;
  totalReceived: number;
  passQuantity: number;
  reworkQuantity: number;
  rejectQuantity: number;
  actor: Actor;
  recipients: Array<{ id: string; name: string; email: string }>;
}

export async function sendQcSubmittedNotifications(input: QcNotificationInput): Promise<EmailDeliveryResult[]> {
  const url = recordLink(input.recordId);
  const results: EmailDeliveryResult[] = [];
  for (const recipient of input.recipients) {
    const template = buildQcSubmittedEmail({
      recipientName: recipient.name,
      receivingNumber: input.receivingNumber,
      supplier: input.supplier,
      product: input.product,
      decisionLabel: FINAL_DECISION_META[input.finalDecision].label,
      submittedBy: input.actor.name,
      totalReceived: input.totalReceived,
      passQuantity: input.passQuantity,
      reworkQuantity: input.reworkQuantity,
      rejectQuantity: input.rejectQuantity,
      url,
    });
    results.push(await getMailer().send({ to: recipient.email, ...template }));
  }
  return results;
}

export async function sendQcReopenedNotifications(input: {
  recordId: string;
  receivingNumber: string;
  actor: Actor;
  reason: string;
  recipients: Array<{ id: string; name: string; email: string }>;
}): Promise<EmailDeliveryResult[]> {
  const url = recordLink(input.recordId);
  const results: EmailDeliveryResult[] = [];
  for (const recipient of input.recipients) {
    const template = buildQcReopenedEmail({
      recipientName: recipient.name,
      receivingNumber: input.receivingNumber,
      reopenedBy: input.actor.name,
      reason: input.reason,
      url,
    });
    results.push(await getMailer().send({ to: recipient.email, ...template }));
  }
  return results;
}
