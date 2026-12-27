import { getDb } from "@/lib/db/client";
import { handleApi, jsonSuccess } from "@/lib/api/response";
import { requireApiActor } from "@/lib/auth/session";
import { listEmailDeliveries } from "@/features/settings/server/email-log-service";

export const runtime = "nodejs";

export async function GET(): Promise<Response> {
  return handleApi(async () => {
    await requireApiActor(["SUPER_ADMIN"]);
    const deliveries = await listEmailDeliveries(getDb());
    return jsonSuccess(deliveries);
  });
}
