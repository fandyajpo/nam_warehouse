import { getDb } from "@/lib/db/client";
import { handleApi, jsonSuccess } from "@/lib/api/response";
import { requireApiActor } from "@/lib/auth/session";
import { readJsonObject, searchParamsToObject } from "@/lib/api/request";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { createUserService } from "@/features/users/server/user-service";

export const runtime = "nodejs";

export async function GET(request: Request): Promise<Response> {
  return handleApi(async () => {
    const actor = await requireApiActor(["SUPER_ADMIN"]);
    const query = searchParamsToObject(new URL(request.url).searchParams);
    const result = await createUserService({ db: getDb() }).listUsers(actor, query);
    return jsonSuccess(result);
  });
}

export async function POST(request: Request): Promise<Response> {
  return handleApi(async () => {
    const actor = await requireApiActor(["SUPER_ADMIN"]);
    enforceRateLimit(`users:invite:${actor.id}`, 20, 60 * 60 * 1000);
    const body = await readJsonObject(request);
    const result = await createUserService({ db: getDb() }).inviteUser(actor, body);
    return jsonSuccess(result, 201);
  });
}
