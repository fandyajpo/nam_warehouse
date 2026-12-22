import { randomBytes, randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { and, asc, count, desc, eq, like, or } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { account, session, user, verification } from "@/lib/db/schema";
import { AppError, badRequest, conflict, forbidden, notFound } from "@/lib/errors";
import { canAssignQc, canManageUsers, canUpdateUser } from "@/lib/permissions";
import { INVITE_AND_RESET_EXPIRY_HOURS, sendInvitationEmail, sendPasswordResetEmail } from "@/lib/email";
import { getAppUrl } from "@/lib/env";
import { createUserSchema, updateUserSchema, userListQuerySchema } from "@/schemas/user";
import type { UpdateUserInput, UserListQuery } from "@/schemas/user";
import { ROLE_META } from "@/features/qc/constants";
import type { Actor, Role } from "@/types/domain";
import { writeAuditLog } from "@/features/audit/server/audit-service";
import type { EmailDeliveryResult } from "@/lib/email";

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
  mustSetPassword: boolean;
  emailVerified: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PagedUsers {
  items: PublicUser[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface ActiveEmployee {
  id: string;
  name: string;
  email: string;
}

const RESET_TOKEN_PREFIX = "reset-password:";

function toPublicUser(row: typeof user.$inferSelect): PublicUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    isActive: row.isActive,
    mustSetPassword: row.mustSetPassword,
    emailVerified: row.emailVerified,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function assertActiveActor(actor: Actor): void {
  if (!actor.isActive) throw forbidden("Your account is inactive.");
}

function resetUrl(token: string): string {
  return `${getAppUrl()}/reset-password?token=${encodeURIComponent(token)}`;
}

export function createUserService({ db }: { db: Database }) {
  async function getUserRow(actor: Actor, targetId: string): Promise<PublicUser> {
    assertActiveActor(actor);
    if (!canManageUsers(actor.role)) throw forbidden("Only a Super Admin can manage users.");
    const [row] = await db.select().from(user).where(eq(user.id, targetId)).limit(1);
    if (!row) throw notFound("User not found.");
    return toPublicUser(row);
  }

  async function listUsers(actor: Actor, rawQuery: UserListQuery | Record<string, unknown>): Promise<PagedUsers> {
    assertActiveActor(actor);
    if (!canManageUsers(actor.role)) throw forbidden("Only a Super Admin can manage users.");
    const query = userListQuerySchema.parse(rawQuery);

    const conditions = [];
    if (query.search) {
      const pattern = `%${query.search}%`;
      conditions.push(or(like(user.name, pattern), like(user.email, pattern)));
    }
    if (query.role) conditions.push(eq(user.role, query.role));
    if (query.status === "active") conditions.push(eq(user.isActive, true));
    if (query.status === "inactive") conditions.push(eq(user.isActive, false));
    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const sortColumn =
      query.sortBy === "name"
        ? user.name
        : query.sortBy === "email"
          ? user.email
          : query.sortBy === "role"
            ? user.role
            : user.createdAt;
    const orderBy = query.sortOrder === "asc" ? asc(sortColumn) : desc(sortColumn);

    const [totalRow] = await db.select({ value: count() }).from(user).where(where);
    const total = totalRow?.value ?? 0;
    const rows = await db
      .select()
      .from(user)
      .where(where)
      .orderBy(orderBy)
      .limit(query.pageSize)
      .offset((query.page - 1) * query.pageSize);

    return {
      items: rows.map(toPublicUser),
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    };
  }

  async function inviteUser(
    actor: Actor,
    rawInput: Record<string, unknown>,
  ): Promise<{ user: PublicUser; inviteEmailStatus: EmailDeliveryResult["status"] }> {
    assertActiveActor(actor);
    if (!canManageUsers(actor.role)) throw forbidden("Only a Super Admin can create users.");
    const input = createUserSchema.parse(rawInput);

    const [existing] = await db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.email, input.email))
      .limit(1);
    if (existing) throw conflict("An account with this email already exists.", "EMAIL_IN_USE");

    const now = new Date();
    const userId = randomUUID();
    const token = randomBytes(32).toString("base64url");
    const placeholderPassword = await hashPassword(randomBytes(32).toString("base64url"));
    const expiresAt = new Date(now.getTime() + INVITE_AND_RESET_EXPIRY_HOURS * 60 * 60 * 1000);

    await db.transaction(async (tx) => {
      await tx.insert(user).values({
        id: userId,
        name: input.name,
        email: input.email,
        emailVerified: true,
        image: null,
        role: input.role,
        isActive: true,
        mustSetPassword: true,
        createdAt: now,
        updatedAt: now,
      });
      await tx.insert(account).values({
        id: randomUUID(),
        accountId: userId,
        providerId: "credential",
        userId,
        password: placeholderPassword,
        createdAt: now,
        updatedAt: now,
      });
      await tx.insert(verification).values({
        id: randomUUID(),
        identifier: `${RESET_TOKEN_PREFIX}${token}`,
        value: userId,
        expiresAt,
        createdAt: now,
        updatedAt: now,
      });
      await writeAuditLog(tx, {
        actorId: actor.id,
        action: "user.created",
        entityType: "user",
        entityId: userId,
        newValue: { name: input.name, email: input.email, role: input.role },
      });
    });

    const emailResult = await sendInvitationEmail({
      name: input.name,
      email: input.email,
      roleLabel: ROLE_META[input.role].label,
      url: resetUrl(token),
    });

    const [created] = await db.select().from(user).where(eq(user.id, userId)).limit(1);
    if (!created) throw new AppError(500, "USER_CREATE_FAILED", "The account could not be created.");
    return { user: toPublicUser(created), inviteEmailStatus: emailResult.status };
  }

  async function updateUser(
    actor: Actor,
    targetId: string,
    rawInput: UpdateUserInput | Record<string, unknown>,
  ): Promise<PublicUser> {
    assertActiveActor(actor);
    if (!canManageUsers(actor.role)) throw forbidden("Only a Super Admin can manage users.");
    const input = updateUserSchema.parse(rawInput);

    const [target] = await db.select().from(user).where(eq(user.id, targetId)).limit(1);
    if (!target) throw notFound("User not found.");

    const decision = canUpdateUser(actor, targetId, {
      targetRole: target.role,
      ...(input.role !== undefined ? { nextRole: input.role } : {}),
      ...(input.isActive !== undefined ? { nextIsActive: input.isActive } : {}),
    });
    if (!decision.allowed) throw forbidden(decision.reason ?? "You cannot update this user.");

    const nextName = input.name ?? target.name;
    const nextRole = input.role ?? target.role;
    const nextIsActive = input.isActive ?? target.isActive;
    const now = new Date();

    const nameChanged = nextName !== target.name;
    const roleChanged = nextRole !== target.role;
    const activeChanged = nextIsActive !== target.isActive;

    if (!nameChanged && !roleChanged && !activeChanged) {
      return toPublicUser(target);
    }

    await db.transaction(async (tx) => {
      await tx
        .update(user)
        .set({ name: nextName, role: nextRole, isActive: nextIsActive, updatedAt: now })
        .where(eq(user.id, targetId));

      if (activeChanged && !nextIsActive) {
        // Deactivation revokes every active session immediately.
        await tx.delete(session).where(eq(session.userId, targetId));
      }

      if (nameChanged) {
        await writeAuditLog(tx, {
          actorId: actor.id,
          action: "user.updated",
          entityType: "user",
          entityId: targetId,
          oldValue: { name: target.name },
          newValue: { name: nextName },
        });
      }
      if (roleChanged) {
        await writeAuditLog(tx, {
          actorId: actor.id,
          action: "user.role_changed",
          entityType: "user",
          entityId: targetId,
          oldValue: { role: target.role },
          newValue: { role: nextRole },
        });
      }
      if (activeChanged) {
        await writeAuditLog(tx, {
          actorId: actor.id,
          action: nextIsActive ? "user.activated" : "user.deactivated",
          entityType: "user",
          entityId: targetId,
          oldValue: { isActive: target.isActive },
          newValue: { isActive: nextIsActive },
        });
      }
    });

    const [updated] = await db.select().from(user).where(eq(user.id, targetId)).limit(1);
    if (!updated) throw notFound("User not found.");
    return toPublicUser(updated);
  }

  /** Super Admin triggers a secure password reset / re-invitation email. */
  async function requestCredentialReset(
    actor: Actor,
    targetId: string,
  ): Promise<{ emailStatus: EmailDeliveryResult["status"] }> {
    assertActiveActor(actor);
    if (!canManageUsers(actor.role)) throw forbidden("Only a Super Admin can reset credentials.");
    const [target] = await db.select().from(user).where(eq(user.id, targetId)).limit(1);
    if (!target) throw notFound("User not found.");
    if (!target.isActive) {
      throw badRequest("Activate this account before sending sign-in credentials.", "ACCOUNT_INACTIVE");
    }

    const now = new Date();
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(now.getTime() + INVITE_AND_RESET_EXPIRY_HOURS * 60 * 60 * 1000);

    await db.transaction(async (tx) => {
      // Invalidate earlier reset links for this user before issuing a new one.
      await tx
        .delete(verification)
        .where(
          and(
            like(verification.identifier, `${RESET_TOKEN_PREFIX}%`),
            eq(verification.value, targetId),
          ),
        );
      await tx.insert(verification).values({
        id: randomUUID(),
        identifier: `${RESET_TOKEN_PREFIX}${token}`,
        value: targetId,
        expiresAt,
        createdAt: now,
        updatedAt: now,
      });
      await writeAuditLog(tx, {
        actorId: actor.id,
        action: "user.credentials_reset_requested",
        entityType: "user",
        entityId: targetId,
        newValue: { email: target.email },
      });
    });

    const url = resetUrl(token);
    const emailResult = target.mustSetPassword
      ? await sendInvitationEmail({
          name: target.name,
          email: target.email,
          roleLabel: ROLE_META[target.role].label,
          url,
        })
      : await sendPasswordResetEmail({ name: target.name, email: target.email, url });

    return { emailStatus: emailResult.status };
  }

  /** Active employees available as QC operators. Admins and Super Admins only. */
  async function listActiveEmployees(actor: Actor): Promise<ActiveEmployee[]> {
    assertActiveActor(actor);
    if (!canAssignQc(actor.role)) throw forbidden("You do not have permission to list employees.");
    const rows = await db
      .select({ id: user.id, name: user.name, email: user.email })
      .from(user)
      .where(and(eq(user.isActive, true), eq(user.role, "EMPLOYEE")))
      .orderBy(asc(user.name));
    return rows;
  }

  return {
    getUser: getUserRow,
    listUsers,
    inviteUser,
    updateUser,
    requestCredentialReset,
    listActiveEmployees,
  };
}

export type UserService = ReturnType<typeof createUserService>;
