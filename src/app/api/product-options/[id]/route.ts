import { getDb } from "@/lib/db/client";
import { handleApi, jsonSuccess } from "@/lib/api/response";
import { requireApiActor } from "@/lib/auth/session";
import { readJsonObject } from "@/lib/api/request";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { createProductOptionService } from "@/features/product-options/server/product-option-service";

export const runtime = "nodejs";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  return handleApi(async () => {
    const actor = await requireApiActor(["ADMIN", "SUPER_ADMIN"]);
    enforceRateLimit(`product-options:update:${actor.id}`, 120, 60 * 1000);
    const { id } = await context.params;
    const body = await readJsonObject(request);
    const option = await createProductOptionService({ db: getDb() }).updateOption(actor, id, body);
    return jsonSuccess(option);
  });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  return handleApi(async () => {
    const actor = await requireApiActor(["ADMIN", "SUPER_ADMIN"]);
    enforceRateLimit(`product-options:delete:${actor.id}`, 120, 60 * 1000);
    const { id } = await context.params;
    const result = await createProductOptionService({ db: getDb() }).deleteOption(actor, id);
    return jsonSuccess(result);
  });
}
