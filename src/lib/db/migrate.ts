import path from "node:path";
import { migrate } from "drizzle-orm/libsql/migrator";
import type { Database } from "./client";

export async function runMigrations(
  db: Database,
  migrationsFolder = path.join(process.cwd(), "src/lib/db/migrations"),
): Promise<void> {
  await migrate(db, { migrationsFolder });
}
