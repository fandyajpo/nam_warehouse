import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Actor, Role } from "@/types/domain";
import { ROLES } from "@/types/domain";
import { forbidden, unauthorized } from "@/lib/errors";
import { auth } from "./server";

function asRole(value: unknown): Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value)
    ? (value as Role)
    : "EMPLOYEE";
}

/**
 * Resolve the signed-in actor from the Better Auth session. Inactive accounts
 * are rejected here even if a session cookie still exists.
 */
export const getSessionActor = cache(async (): Promise<Actor | null> => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  const authUser = session.user;
  const isActive = "isActive" in authUser ? authUser.isActive === true : false;
  if (!isActive) return null;
  return {
    id: authUser.id,
    name: authUser.name,
    email: authUser.email,
    role: asRole("role" in authUser ? authUser.role : undefined),
    isActive,
  };
});

/** Page helper: redirects to the login page when there is no usable session. */
export async function requireActor(): Promise<Actor> {
  const actor = await getSessionActor();
  if (!actor) redirect("/login");
  return actor;
}

/** Page helper: also enforces the allowed roles, redirecting to the dashboard. */
export async function requirePageActor(roles: readonly Role[]): Promise<Actor> {
  const actor = await requireActor();
  if (!roles.includes(actor.role)) redirect("/dashboard");
  return actor;
}

/** API helper: returns 401/403 as typed errors for the central error handler. */
export async function requireApiActor(roles?: readonly Role[]): Promise<Actor> {
  const actor = await getSessionActor();
  if (!actor) throw unauthorized();
  if (roles && !roles.includes(actor.role)) throw forbidden();
  return actor;
}
