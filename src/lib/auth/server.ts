import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { APIError } from "better-auth/api";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { account, session, user, verification } from "@/lib/db/schema";
import { getAppUrl, getAuthSecret } from "@/lib/env";
import {
  INVITE_AND_RESET_EXPIRY_HOURS,
  sendInvitationEmail,
  sendPasswordResetEmail,
  sendVerificationEmail,
} from "@/lib/email";
import { ROLE_META } from "@/features/qc/constants";
import { ROLES } from "@/types/domain";
import type { Role } from "@/types/domain";

function asRole(value: unknown): Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value)
    ? (value as Role)
    : "EMPLOYEE";
}

export const auth = betterAuth({
  appName: "QCMS",
  baseURL: getAppUrl(),
  secret: getAuthSecret(),
  database: drizzleAdapter(getDb(), {
    provider: "sqlite",
    schema: { user, session, account, verification },
  }),
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    requireEmailVerification: true,
    minPasswordLength: 10,
    maxPasswordLength: 128,
    resetPasswordTokenExpiresIn: INVITE_AND_RESET_EXPIRY_HOURS * 60 * 60,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user: authUser, token }) => {
      const url = `${getAppUrl()}/reset-password?token=${encodeURIComponent(token)}`;
      const mustSetPassword =
        "mustSetPassword" in authUser && authUser.mustSetPassword === true;
      if (mustSetPassword) {
        await sendInvitationEmail({
          name: authUser.name,
          email: authUser.email,
          roleLabel: ROLE_META[asRole("role" in authUser ? authUser.role : "EMPLOYEE")].label,
          url,
        });
      } else {
        await sendPasswordResetEmail({
          name: authUser.name,
          email: authUser.email,
          url,
        });
      }
    },
    onPasswordReset: async ({ user: authUser }) => {
      const db = getDb();
      await db
        .update(user)
        .set({ mustSetPassword: false, emailVerified: true, updatedAt: new Date() })
        .where(eq(user.id, authUser.id));
      console.info("[auth] user set a new password", { userId: authUser.id });
    },
  },
  emailVerification: {
    sendOnSignUp: false,
    autoSignInAfterVerification: false,
    expiresIn: 60 * 60 * 24,
    sendVerificationEmail: async ({ user: authUser, token }) => {
      const url = `${getAppUrl()}/verify-email?token=${encodeURIComponent(token)}`;
      await sendVerificationEmail({ name: authUser.name, email: authUser.email, url });
    },
  },
  user: {
    additionalFields: {
      role: {
        type: "string",
        required: true,
        defaultValue: "EMPLOYEE",
        input: false,
      },
      isActive: {
        type: "boolean",
        required: true,
        defaultValue: true,
        input: false,
      },
      mustSetPassword: {
        type: "boolean",
        required: true,
        defaultValue: false,
        input: false,
      },
    },
  },
  session: {
    expiresIn: 60 * 60 * 8,
    updateAge: 60 * 60,
  },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 8 },
      "/sign-up/email": { window: 300, max: 5 },
      "/request-password-reset": { window: 300, max: 5 },
      "/reset-password": { window: 300, max: 10 },
      "/send-verification-email": { window: 300, max: 5 },
    },
  },
  databaseHooks: {
    session: {
      create: {
        before: async (newSession) => {
          const db = getDb();
          const [target] = await db
            .select({ isActive: user.isActive })
            .from(user)
            .where(eq(user.id, newSession.userId))
            .limit(1);
          if (!target || !target.isActive) {
            throw new APIError("FORBIDDEN", {
              message: "This account is inactive. Contact an administrator.",
              code: "ACCOUNT_INACTIVE",
            });
          }
        },
      },
    },
  },
  plugins: [nextCookies()],
});

export type AuthSession = typeof auth.$Infer.Session;
