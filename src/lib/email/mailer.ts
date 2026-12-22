import { readFileSync } from "node:fs";
import type { Transport, Address, TransportOptions } from "@sendust/ts";
import { isSmtpConfigured } from "@/lib/env";

export interface OutgoingEmail {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface EmailDeliveryResult {
  status: "sent" | "failed" | "skipped";
  providerStatus?: "accepted" | "rejected" | "unknown";
  errorCode?: string;
}

export interface Mailer {
  send(email: OutgoingEmail): Promise<EmailDeliveryResult>;
}

const globalForMail = globalThis as unknown as {
  __qcmsTransport?: Transport;
};

function parseAddress(raw: string): Address {
  const trimmed = raw.trim();
  const match = /^(.*?)\s*<([^<>]+)>$/.exec(trimmed);
  if (match) {
    const name = (match[1] ?? "").trim().replace(/^"|"$/g, "");
    const address = (match[2] ?? "").trim();
    return name.length > 0 ? { name, address } : address;
  }
  return trimmed;
}

function readSmtpConfig(): TransportOptions {
  const host = process.env.SMTP_HOST;
  const from = process.env.EMAIL_FROM;
  if (!host || !from) {
    throw new Error("SMTP_HOST and EMAIL_FROM are required to build the mail transport.");
  }
  const secureRaw = process.env.SMTP_SECURE ?? "starttls";
  const secure = secureRaw === "tls" ? "tls" : "starttls";
  const port = Number.parseInt(process.env.SMTP_PORT ?? "587", 10);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const rootCertPath = process.env.SMTP_TLS_ROOT_CERT;
  const tlsRootCertificate = rootCertPath ? readFileSync(rootCertPath, "utf8").trim() : undefined;

  return {
    host,
    port: Number.isFinite(port) ? port : 587,
    secure,
    ...(user && pass ? { auth: { user, pass } } : {}),
    ...(tlsRootCertificate ? { tlsRootCertificate } : {}),
    timeouts: { connectMs: 10_000, operationMs: 20_000, totalMs: 30_000, closeMs: 35_000 },
    delivery: { maxAttempts: 2, retryBaseMs: 300, retryMaxMs: 2_000, sessionIdleMs: 30_000 },
  };
}

async function getTransport(): Promise<Transport> {
  const existing = globalForMail.__qcmsTransport;
  if (existing && existing.state === "open") return existing;

  const { createTransport } = await import("@sendust/ts");
  const transport = createTransport(readSmtpConfig());
  globalForMail.__qcmsTransport = transport;
  return transport;
}

function extractErrorInfo(error: unknown): { code: string; category?: string } {
  if (error && typeof error === "object") {
    const record = error as Record<string, unknown>;
    const code = typeof record.code === "string" ? record.code : "EMAIL_SEND_FAILED";
    const category = typeof record.category === "string" ? record.category : undefined;
    return category ? { code, category } : { code };
  }
  return { code: "EMAIL_SEND_FAILED" };
}

/**
 * Sendust-backed mailer. Every failure is logged and returned, never thrown,
 * so an email outage cannot roll back a committed business operation.
 */
export const sendustMailer: Mailer = {
  async send(email: OutgoingEmail): Promise<EmailDeliveryResult> {
    if (!isSmtpConfigured()) {
      console.warn("[email] SMTP is not configured; message skipped", {
        subject: email.subject,
        recipient: email.to,
      });
      return { status: "skipped" };
    }

    try {
      const transport = await getTransport();
      const result = await transport.send({
        from: parseAddress(process.env.EMAIL_FROM ?? ""),
        to: [email.to],
        subject: email.subject,
        text: email.text,
        html: email.html,
      });

      if (result.status === "accepted") {
        return { status: "sent", providerStatus: "accepted" };
      }

      console.error("[email] relay did not accept the message", {
        subject: email.subject,
        recipient: email.to,
        relayStatus: result.status,
        smtpCode: result.response?.code,
        recipients: result.recipients.map((item) => ({ status: item.status })),
      });
      return {
        status: "failed",
        providerStatus: result.status,
        ...(result.response ? { errorCode: `SMTP_${result.response.code}` } : {}),
      };
    } catch (error) {
      const info = extractErrorInfo(error);
      console.error("[email] send failed", {
        subject: email.subject,
        recipient: email.to,
        code: info.code,
        ...(info.category ? { category: info.category } : {}),
      });
      return { status: "failed", errorCode: info.code };
    }
  },
};

/** Test seam: replace the mailer in tests or scripts. */
let activeMailer: Mailer = sendustMailer;

export function getMailer(): Mailer {
  return activeMailer;
}

export function setMailerForTests(mailer: Mailer): void {
  activeMailer = mailer;
}
