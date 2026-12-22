import { getDb } from "@/lib/db/client";
import { handleApi, jsonSuccess } from "@/lib/api/response";
import { requireApiActor } from "@/lib/auth/session";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { createUserService } from "@/features/users/server/user-service";

export const runtime = "nodejs";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  return handleApi(async () => {
    const actor = await requireApiActor(["SUPER_ADMIN"]);
    enforceRateLimit(`users:reset:${actor.id}`, 20, 60 * 60 * 1000);
    const { id } = await context.params;
    const result = await createUserService({ db: getDb() }).requestCredentialReset(actor, id);
    return jsonSuccess(result);
  });
}
