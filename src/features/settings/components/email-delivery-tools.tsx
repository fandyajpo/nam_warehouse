"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Send } from "lucide-react";
import { toast } from "sonner";
import { sendTestEmail } from "@/features/settings/api/settings-api";
import { describeEmailFailure } from "@/lib/email/status";
import { getApiErrorMessage } from "@/lib/api/client";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function EmailDeliveryTools({ defaultEmail }: { defaultEmail: string }) {
  const router = useRouter();
  const [email, setEmail] = useState(defaultEmail);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  async function send() {
    setPending(true);
    setResult(null);
    try {
      const response = await sendTestEmail(email.trim());
      if (response.status === "sent") {
        setResult({ ok: true, message: `Test email accepted for ${email.trim()}.` });
        toast.success("Test email sent.");
      } else {
        const message = describeEmailFailure(response.status, response.errorCode ?? undefined);
        setResult({ ok: false, message: `Test email failed: ${message}` });
        toast.warning("Test email was not sent.");
      }
      router.refresh();
    } catch (error) {
      setResult({ ok: false, message: getApiErrorMessage(error) });
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-3 border-t border-line pt-4">
      <div className="space-y-1.5">
        <Label htmlFor="test-email-to">Send a test email to</Label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            id="test-email-to"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="name@company.com"
          />
          <Button type="button" onClick={() => void send()} disabled={pending || email.trim().length === 0}>
            <Send />
            {pending ? "Sending…" : "Send test email"}
          </Button>
        </div>
      </div>
      {result ? (
        <Alert variant={result.ok ? "success" : "warning"}>
          <span>{result.message}</span>
        </Alert>
      ) : null}
    </div>
  );
}
