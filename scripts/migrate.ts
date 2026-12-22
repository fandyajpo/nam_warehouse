import "dotenv/config";
import { config } from "dotenv";
import fs from "node:fs";
import path from "node:path";

config({ path: [".env.local", ".env"], override: false });

async function main(): Promise<void> {
  const { createDatabase } = await import("../src/lib/db/client");
  const { runMigrations } = await import("../src/lib/db/migrate");
  const { getDatabaseAuthToken, getDatabaseUrl } = await import("../src/lib/env");

  const url = getDatabaseUrl();
  if (url.startsWith("file:")) {
    const filePath = url.slice("file:".length);
    fs.mkdirSync(path.dirname(path.resolve(filePath)), { recursive: true });
  }

  const { db, close } = createDatabase(url, getDatabaseAuthToken());
  try {
    await runMigrations(db);
    console.log(`Migrations applied to ${url}`);
  } finally {
    close();
  }
}

main().catch((error: unknown) => {
  console.error("Migration failed:", error);
  process.exit(1);
});
