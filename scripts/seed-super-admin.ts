import "dotenv/config";
import { config } from "dotenv";
import fs from "node:fs";
import path from "node:path";
import { randomBytes, randomUUID } from "node:crypto";

config({ path: [".env.local", ".env"], override: false });

const MIN_PASSWORD_LENGTH = 10;

async function main(): Promise<void> {
  const { createDatabase } = await import("../src/lib/db/client");
  const { runMigrations } = await import("../src/lib/db/migrate");
  const { getDatabaseAuthToken, getDatabaseUrl } = await import("../src/lib/env");
  const { user, account, session } = await import("../src/lib/db/schema");
  const { eq, and } = await import("drizzle-orm");
  const { hashPassword } = await import("better-auth/crypto");

  const url = getDatabaseUrl();
  if (url.startsWith("file:")) {
    fs.mkdirSync(path.dirname(path.resolve(url.slice("file:".length))), { recursive: true });
  }

  const email = (process.env.SUPER_ADMIN_EMAIL ?? "").trim().toLowerCase();
  const name = (process.env.SUPER_ADMIN_NAME ?? "Super Admin").trim();
  if (!email) {
    throw new Error("SUPER_ADMIN_EMAIL is required to seed the first Super Admin.");
  }

  const envPassword = process.env.SUPER_ADMIN_PASSWORD;
  if (envPassword && envPassword.length > 0 && envPassword.length < MIN_PASSWORD_LENGTH) {
    throw new Error(
      `SUPER_ADMIN_PASSWORD must be at least ${MIN_PASSWORD_LENGTH} characters (got ${envPassword.length}).`,
    );
  }

  const { db, close } = createDatabase(url, getDatabaseAuthToken());
  try {
    await runMigrations(db);

    const [existing] = await db.select().from(user).where(eq(user.email, email)).limit(1);
    const now = new Date();

    if (existing) {
      if (existing.role !== "SUPER_ADMIN") {
        console.log(
          `Seed skipped: ${email} already exists with role ${existing.role}. Use another email or the user admin page.`,
        );
        return;
      }
      if (!envPassword) {
        console.log(
          `Seed skipped: ${email} already exists. Set SUPER_ADMIN_PASSWORD (>= ${MIN_PASSWORD_LENGTH} chars) to reset its password.`,
        );
        return;
      }

      const passwordHash = await hashPassword(envPassword);
      await db.transaction(async (tx) => {
        await tx
          .update(user)
          .set({ isActive: true, emailVerified: true, mustSetPassword: false, updatedAt: now })
          .where(eq(user.id, existing.id));

        const [credential] = await tx
          .select()
          .from(account)
          .where(and(eq(account.userId, existing.id), eq(account.providerId, "credential")))
          .limit(1);

        if (credential) {
          await tx
            .update(account)
            .set({ password: passwordHash, updatedAt: now })
            .where(eq(account.id, credential.id));
        } else {
          await tx.insert(account).values({
            id: randomUUID(),
            accountId: existing.id,
            providerId: "credential",
            userId: existing.id,
            password: passwordHash,
            createdAt: now,
            updatedAt: now,
          });
        }

        await tx.delete(session).where(eq(session.userId, existing.id));
      });

      console.log(`Super Admin password reset for ${email}. Existing sessions were signed out.`);
      return;
    }

    const password = envPassword ?? randomBytes(18).toString("base64url");
    if (!envPassword) {
      console.log("SUPER_ADMIN_PASSWORD was not set. A random password was generated:");
      console.log(`  Email:    ${email}`);
      console.log(`  Password: ${password}`);
      console.log("Store this password now. It is shown once and only a hash is stored.");
    }

    const userId = randomUUID();
    const passwordHash = await hashPassword(password);

    await db.transaction(async (tx) => {
      await tx.insert(user).values({
        id: userId,
        name,
        email,
        emailVerified: true,
        image: null,
        role: "SUPER_ADMIN",
        isActive: true,
        mustSetPassword: false,
        createdAt: now,
        updatedAt: now,
      });
      await tx.insert(account).values({
        id: randomUUID(),
        accountId: userId,
        providerId: "credential",
        userId,
        password: passwordHash,
        createdAt: now,
        updatedAt: now,
      });
    });

    console.log(`Super Admin created for ${email}.`);
  } finally {
    close();
  }
}

main().catch((error: unknown) => {
  console.error("Seed failed:", error);
  process.exit(1);
});
