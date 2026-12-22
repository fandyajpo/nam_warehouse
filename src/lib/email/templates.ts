export interface EmailTemplate {
  subject: string;
  html: string;
  text: string;
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function paragraph(text: string): string {
  return `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#292524;">${text}</p>`;
}

function detailRows(rows: Array<[string, string]>): string {
  const cells = rows
    .map(
      ([label, value]) =>
        `<tr><td style="padding:8px 12px 8px 0;font-size:12px;letter-spacing:.04em;text-transform:uppercase;color:#78716c;white-space:nowrap;vertical-align:top;">${escapeHtml(label)}</td><td style="padding:8px 0;font-size:14px;color:#1c1917;font-weight:600;">${escapeHtml(value)}</td></tr>`,
    )
    .join("");
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="border-top:1px solid #e7e5e4;border-bottom:1px solid #e7e5e4;margin:18px 0;width:100%;">${cells}</table>`;
}

function button(label: string, url: string): string {
  const safeUrl = escapeHtml(url);
  return `<p style="margin:22px 0 6px;"><a href="${safeUrl}" style="display:inline-block;background:#1c1917;color:#fafaf9;text-decoration:none;font-size:14px;font-weight:600;padding:11px 18px;border-radius:4px;">${escapeHtml(label)}</a></p>
<p style="margin:0 0 14px;font-size:12px;line-height:1.5;color:#78716c;word-break:break-all;">If the button does not open, copy this link into your browser:<br />${safeUrl}</p>`;
}

function layout(title: string, bodyHtml: string): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)}</title>
  </head>
  <body style="margin:0;padding:0;background:#f5f5f4;font-family:Helvetica,Arial,sans-serif;">
    <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background:#f5f5f4;padding:28px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:560px;background:#ffffff;border:1px solid #d6d3d1;border-radius:6px;">
            <tr>
              <td style="padding:20px 28px;border-bottom:2px solid #1c1917;">
                <span style="font-size:13px;font-weight:700;letter-spacing:.14em;color:#1c1917;">QCMS</span>
                <span style="font-size:12px;color:#78716c;padding-left:10px;">Quality Control Management System</span>
              </td>
            </tr>
            <tr>
              <td style="padding:26px 28px 22px;">
                <h1 style="margin:0 0 16px;font-size:21px;line-height:1.3;color:#1c1917;">${escapeHtml(title)}</h1>
                ${bodyHtml}
              </td>
            </tr>
            <tr>
              <td style="padding:14px 28px;border-top:1px solid #e7e5e4;font-size:12px;color:#78716c;">
                This message was sent automatically by QCMS. Do not reply to this email.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export function buildInvitationEmail(input: {
  name: string;
  roleLabel: string;
  url: string;
  expiresInHours: number;
}): EmailTemplate {
  const subject = "Your QCMS account invitation";
  const body = [
    paragraph(`Hello ${escapeHtml(input.name)},`),
    paragraph(
      `An account was created for you in QCMS with the <strong>${escapeHtml(input.roleLabel)}</strong> role. Set your password to activate your sign-in.`,
    ),
    button("Set your password", input.url),
    paragraph(
      `This link expires in ${input.expiresInHours} hours. If you were not expecting this invitation, contact your system administrator.`,
    ),
  ].join("");
  const text = `Hello ${input.name},\n\nAn account was created for you in QCMS with the ${input.roleLabel} role.\nSet your password here: ${input.url}\n\nThis link expires in ${input.expiresInHours} hours.`;
  return { subject, html: layout(subject, body), text };
}

export function buildPasswordResetEmail(input: {
  name: string;
  url: string;
  expiresInHours: number;
}): EmailTemplate {
  const subject = "Reset your QCMS password";
  const body = [
    paragraph(`Hello ${escapeHtml(input.name)},`),
    paragraph("We received a request to reset your QCMS password. Use the button below to choose a new password."),
    button("Choose a new password", input.url),
    paragraph(
      `This link expires in ${input.expiresInHours} hours. If you did not request a reset, you can ignore this email; your password stays the same.`,
    ),
  ].join("");
  const text = `Hello ${input.name},\n\nReset your QCMS password here: ${input.url}\n\nThis link expires in ${input.expiresInHours} hours. If you did not request a reset, ignore this email.`;
  return { subject, html: layout(subject, body), text };
}

export function buildVerificationEmail(input: { name: string; url: string }): EmailTemplate {
  const subject = "Verify your QCMS email address";
  const body = [
    paragraph(`Hello ${escapeHtml(input.name)},`),
    paragraph("Confirm your email address to finish setting up your QCMS account."),
    button("Verify email address", input.url),
    paragraph("If you did not create this account, you can ignore this email."),
  ].join("");
  const text = `Hello ${input.name},\n\nVerify your QCMS email address: ${input.url}`;
  return { subject, html: layout(subject, body), text };
}

export interface QcSubmittedEmailInput {
  recipientName: string;
  receivingNumber: string;
  supplier: string;
  product: string;
  decisionLabel: string;
  submittedBy: string;
  totalReceived: number;
  passQuantity: number;
  reworkQuantity: number;
  rejectQuantity: number;
  url: string;
}

export function buildQcSubmittedEmail(input: QcSubmittedEmailInput): EmailTemplate {
  const subject = `QC submitted: ${input.receivingNumber} — ${input.decisionLabel}`;
  const body = [
    paragraph(`Hello ${escapeHtml(input.recipientName)},`),
    paragraph(
      `<strong>${escapeHtml(input.submittedBy)}</strong> submitted QC record <strong>${escapeHtml(input.receivingNumber)}</strong>.`,
    ),
    detailRows([
      ["Supplier", input.supplier],
      ["Product", input.product],
      ["Final decision", input.decisionLabel],
      ["Total received", String(input.totalReceived)],
      ["PASS", String(input.passQuantity)],
      ["REWORK", String(input.reworkQuantity)],
      ["REJECT", String(input.rejectQuantity)],
    ]),
    button("Open QC record", input.url),
  ].join("");
  const text = `Hello ${input.recipientName},\n\n${input.submittedBy} submitted QC record ${input.receivingNumber}.\nSupplier: ${input.supplier}\nProduct: ${input.product}\nDecision: ${input.decisionLabel}\nTotal received: ${input.totalReceived} (PASS ${input.passQuantity}, REWORK ${input.reworkQuantity}, REJECT ${input.rejectQuantity})\n\nOpen the record: ${input.url}`;
  return { subject, html: layout(subject, body), text };
}

export interface QcReopenedEmailInput {
  recipientName: string;
  receivingNumber: string;
  reopenedBy: string;
  reason: string;
  url: string;
}

export function buildQcReopenedEmail(input: QcReopenedEmailInput): EmailTemplate {
  const subject = `QC reopened: ${input.receivingNumber}`;
  const body = [
    paragraph(`Hello ${escapeHtml(input.recipientName)},`),
    paragraph(
      `<strong>${escapeHtml(input.reopenedBy)}</strong> reopened submitted QC record <strong>${escapeHtml(input.receivingNumber)}</strong> for correction. The record can be edited and submitted again.`,
    ),
    detailRows([["Reason", input.reason]]),
    button("Open QC record", input.url),
  ].join("");
  const text = `Hello ${input.recipientName},\n\n${input.reopenedBy} reopened QC record ${input.receivingNumber}.\nReason: ${input.reason}\n\nOpen the record: ${input.url}`;
  return { subject, html: layout(subject, body), text };
}
