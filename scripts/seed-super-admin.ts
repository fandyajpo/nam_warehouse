import "dotenv/config";
import { config } from "dotenv";
import fs from "node:fs";
import path from "node:path";
import { randomBytes, randomUUID } from "node:crypto";

config({ path: [".env.local", ".env"], override: false });

async function main(): Promise<void> {
  const { createDatabase } = await import("../src/lib/db/client");
  const { runMigrations } = await import("../src/lib/db/migrate");
  const { getDatabaseAuthToken, getDatabaseUrl } = await import("../src/lib/env");
  const { user, account } = await import("../src/lib/db/schema");
  const { eq } = await import("drizzle-orm");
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

  const { db, close } = createDatabase(url, getDatabaseAuthToken());
  try {
    await runMigrations(db);

    const [existing] = await db.select().from(user).where(eq(user.email, email)).limit(1);
    if (existing) {
      console.log(`Seed skipped: an account already exists for ${email} (role: ${existing.role}).`);
      return;
    }

    const envPassword = process.env.SUPER_ADMIN_PASSWORD;
    const password =
      envPassword && envPassword.length >= 10 ? envPassword : randomBytes(18).toString("base64url");
    if (!envPassword || envPassword.length < 10) {
      console.log("SUPER_ADMIN_PASSWORD was not set (or is shorter than 10 characters). A random password was generated:");
      console.log(`  Email:    ${email}`);
      console.log(`  Password: ${password}`);
      console.log("Store this password now. It is shown once and only a hash is stored.");
    }

    const now = new Date();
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
