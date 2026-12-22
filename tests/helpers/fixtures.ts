import { randomUUID } from "node:crypto";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { hashPassword } from "better-auth/crypto";
import { createDatabase } from "@/lib/db/client";
import type { Database } from "@/lib/db/client";
import { runMigrations } from "@/lib/db/migrate";
import { account, user } from "@/lib/db/schema";
import { setMailerForTests } from "@/lib/email";
import type { OutgoingEmail } from "@/lib/email";
import { AppError } from "@/lib/errors";
import type { Actor, Role } from "@/types/domain";

export const TEST_PASSWORD = "Correct-Horse-42";
export const TEST_APP_URL = "http://localhost:3000";

export interface TestContext {
  db: Database;
  dbUrl: string;
  dbPath: string;
  emails: OutgoingEmail[];
  close: () => Promise<void>;
}

/**
 * Create an isolated, migrated libSQL database plus a recording fake mailer.
 * Also points the process env at this database so the Better Auth singleton
 * (which reads env at import time) talks to the same file.
 */
export async function createTestContext(): Promise<TestContext> {
  const dbPath = path.join(tmpdir(), `qcms-test-${process.pid}-${randomUUID()}.db`);
  const dbUrl = `file:${dbPath}`;

  process.env.TURSO_DATABASE_URL = dbUrl;
  process.env.BETTER_AUTH_URL = TEST_APP_URL;
  process.env.NEXT_PUBLIC_APP_URL = TEST_APP_URL;
  const globalForDb = globalThis as unknown as { __qcmsDb?: Database };
  delete globalForDb.__qcmsDb;

  const { db, close } = createDatabase(dbUrl);
  await runMigrations(db);

  const emails: OutgoingEmail[] = [];
  setMailerForTests({
    send: async (email) => {
      emails.push(email);
      return { status: "sent", providerStatus: "accepted" };
    },
  });

  return {
    db,
    dbUrl,
    dbPath,
    emails,
    close: async () => {
      close();
      await rm(dbPath, { force: true });
      await rm(`${dbPath}-wal`, { force: true });
      await rm(`${dbPath}-shm`, { force: true });
    },
  };
}

export interface SeededUser extends Actor {
  password: string;
}

export interface SeedUserInput {
  name: string;
  email: string;
  role: Role;
  isActive?: boolean;
  emailVerified?: boolean;
  mustSetPassword?: boolean;
  password?: string;
}

/** Insert a user with a working credential account, bypassing invitations. */
export async function seedUser(db: Database, input: SeedUserInput): Promise<SeededUser> {
  const id = randomUUID();
  const now = new Date();
  const password = input.password ?? TEST_PASSWORD;
  const email = input.email.toLowerCase();
  const isActive = input.isActive ?? true;

  await db.insert(user).values({
    id,
    name: input.name,
    email,
    emailVerified: input.emailVerified ?? true,
    image: null,
    role: input.role,
    isActive,
    mustSetPassword: input.mustSetPassword ?? false,
    createdAt: now,
    updatedAt: now,
  });
  await db.insert(account).values({
    id: randomUUID(),
    accountId: id,
    providerId: "credential",
    userId: id,
    password: await hashPassword(password),
    createdAt: now,
    updatedAt: now,
  });

  return { id, name: input.name, email, role: input.role, isActive, password };
}

export function asActor(seeded: SeededUser): Actor {
  return {
    id: seeded.id,
    name: seeded.name,
    email: seeded.email,
    role: seeded.role,
    isActive: seeded.isActive,
  };
}

export function clearEmails(ctx: TestContext): void {
  ctx.emails.length = 0;
}

/** Run a promise expected to fail and return the AppError for detailed checks. */
export async function captureAppError(promise: Promise<unknown>): Promise<AppError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof AppError) return error;
    throw error;
  }
  throw new Error("Expected the operation to fail with an AppError, but it succeeded.");
}
