import { getDb } from "@/lib/db/client";
import { handleApi, jsonSuccess } from "@/lib/api/response";
import { requireApiActor } from "@/lib/auth/session";
import { readJsonObject } from "@/lib/api/request";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { createProductOptionService } from "@/features/product-options/server/product-option-service";

export const runtime = "nodejs";

export async function GET(): Promise<Response> {
  return handleApi(async () => {
    const actor = await requireApiActor();
    const options = await createProductOptionService({ db: getDb() }).listOptions(actor);
    return jsonSuccess(options);
  });
}

export async function POST(request: Request): Promise<Response> {
  return handleApi(async () => {
    const actor = await requireApiActor(["ADMIN", "SUPER_ADMIN"]);
    enforceRateLimit(`product-options:create:${actor.id}`, 60, 60 * 1000);
    const body = await readJsonObject(request);
    const option = await createProductOptionService({ db: getDb() }).createOption(actor, body);
    return jsonSuccess(option, 201);
  });
}
