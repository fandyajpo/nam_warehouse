import { getDb } from "@/lib/db/client";
import { handleApi, jsonSuccess } from "@/lib/api/response";
import { requireApiActor } from "@/lib/auth/session";
import { readJsonObject } from "@/lib/api/request";
import { createUserService } from "@/features/users/server/user-service";

export const runtime = "nodejs";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  return handleApi(async () => {
    const actor = await requireApiActor(["SUPER_ADMIN"]);
    const { id } = await context.params;
    const body = await readJsonObject(request);
    const result = await createUserService({ db: getDb() }).updateUser(actor, id, body);
    return jsonSuccess(result);
  });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  return handleApi(async () => {
    const actor = await requireApiActor(["SUPER_ADMIN"]);
    const { id } = await context.params;
    const result = await createUserService({ db: getDb() }).deleteUser(actor, id);
    return jsonSuccess(result);
  });
}
