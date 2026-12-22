import { createClient } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import { getDatabaseAuthToken, getDatabaseUrl } from "@/lib/env";
import * as schema from "./schema";

export type Database = LibSQLDatabase<typeof schema>;
export type DbTransaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
export type DbExecutor = Database | DbTransaction;

export function createDatabase(url: string, authToken?: string): { db: Database; close: () => void } {
  const client = createClient({
    url,
    ...(authToken ? { authToken } : {}),
  });
  const db = drizzle(client, { schema });
  return {
    db,
    close: () => client.close(),
  };
}

const globalForDb = globalThis as unknown as {
  __qcmsDb?: Database;
};

export function getDb(): Database {
  if (!globalForDb.__qcmsDb) {
    const { db } = createDatabase(getDatabaseUrl(), getDatabaseAuthToken());
    globalForDb.__qcmsDb = db;
  }
  return globalForDb.__qcmsDb;
}
