import { getDb } from "@/lib/db/client";
import { handleApi, jsonSuccess } from "@/lib/api/response";
import { requireApiActor } from "@/lib/auth/session";
import { createUserService } from "@/features/users/server/user-service";

export const runtime = "nodejs";

export async function GET(): Promise<Response> {
  return handleApi(async () => {
    const actor = await requireApiActor(["ADMIN", "SUPER_ADMIN"]);
    const employees = await createUserService({ db: getDb() }).listActiveEmployees(actor);
    return jsonSuccess(employees);
  });
}
