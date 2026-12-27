export type EmailDeliveryStatus = "sent" | "failed" | "skipped";

/** Plain-language reason for an email delivery problem, for admins. */
export function describeEmailFailure(status: EmailDeliveryStatus | string, errorCode?: string): string {
  if (status === "skipped") {
    return "SMTP is not configured. Set SMTP_HOST and EMAIL_FROM (plus SMTP_PORT, SMTP_USER, SMTP_PASS) in the server environment.";
  }
  if (status === "sent") return "The email was accepted by the mail server.";
  switch (errorCode) {
    case "AUTH_FAILED":
      return "The mail server rejected the login. Check SMTP_USER and SMTP_PASS. Gmail and similar providers need an app password, not the normal account password.";
    case "CONNECTION_FAILED":
    case "DNS_FAILED":
    case "NETWORK_ERROR":
      return "QCMS could not reach the mail server. Check SMTP_HOST, SMTP_PORT and the network.";
    case "TLS_FAILED":
    case "CERTIFICATE_ERROR":
      return "The secure connection to the mail server failed. Check SMTP_SECURE and the TLS certificate.";
    case "TIMEOUT":
      return "The mail server did not reply in time. Try again, or check the mail server status.";
    case "RATE_LIMITED":
      return "The mail server is rate limiting QCMS. Wait a few minutes and try again.";
    case "RECIPIENT_REJECTED":
      return "The mail server rejected the recipient address. Check the email address.";
    default:
      return errorCode
        ? `The mail server did not accept the message (${errorCode}). Check the SMTP settings.`
        : "The mail server did not accept the message. Check the SMTP settings.";
  }
}
