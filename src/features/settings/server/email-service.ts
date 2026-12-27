import { z } from "zod";
import type { Database } from "@/lib/db/client";
import { forbidden } from "@/lib/errors";
import { canAccessSettings } from "@/lib/permissions";
import { getAppUrl } from "@/lib/env";
import { sendTestEmail } from "@/lib/email";
import { logEmailDelivery } from "./email-log-service";
import type { Actor } from "@/types/domain";

const testEmailSchema = z.object({
  to: z.string().trim().toLowerCase().email("Enter a valid email address."),
});

export function createEmailService({ db }: { db: Database }) {
  /** Send a test message and record the result so admins see real SMTP errors. */
  async function sendTest(actor: Actor, rawInput: Record<string, unknown>) {
    if (!actor.isActive) throw forbidden("Your account is inactive.");
    if (!canAccessSettings(actor.role)) {
      throw forbidden("Only a Super Admin can send test email.");
    }
    const input = testEmailSchema.parse(rawInput);
    const result = await sendTestEmail({ to: input.to, appUrl: getAppUrl() });
    await logEmailDelivery(db, {
      actorId: actor.id,
      kind: "test",
      recipient: input.to,
      subject: "QCMS test email",
      result,
    });
    return {
      status: result.status,
      errorCode: result.errorCode ?? null,
    };
  }

  return { sendTest };
}

export type EmailService = ReturnType<typeof createEmailService>;
