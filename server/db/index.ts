import "server-only";

import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

declare global {
  // eslint-disable-next-line no-var
  var __dbClient: postgres.Sql | undefined;
  // eslint-disable-next-line no-var
  var __dbInstance: PostgresJsDatabase<typeof schema> | undefined;
}

function createClient() {
  // Vercel's Supabase integration exposes POSTGRES_URL_NON_POOLING by default.
  // Keep DATABASE_URL as the preferred override for local/dev environments.
  const connectionString =
    process.env.DATABASE_URL?.trim() ||
    process.env.POSTGRES_URL_NON_POOLING?.trim() ||
    process.env.POSTGRES_URL?.trim() ||
    process.env.POSTGRES_PRISMA_URL?.trim();

  if (!connectionString) {
    throw new Error(
      "Database connection is missing. Set DATABASE_URL or POSTGRES_URL_NON_POOLING."
    );
  }

  const isLocal =
    connectionString.includes("localhost") ||
    connectionString.includes("127.0.0.1");

  return postgres(connectionString, {
    ssl: isLocal ? undefined : "require",
    max: 1,
    idle_timeout: 20,
    connect_timeout: 10,
    prepare: false,
  });
}

function getSql() {
  if (!globalThis.__dbClient) {
    globalThis.__dbClient = createClient();
  }

  return globalThis.__dbClient;
}

function getDb() {
  if (!globalThis.__dbInstance) {
    globalThis.__dbInstance = drizzle(getSql(), { schema });
  }

  return globalThis.__dbInstance;
}

export const db = new Proxy({} as PostgresJsDatabase<typeof schema>, {
  get(_target, prop) {
    const instance = getDb() as any;
    const value = instance[prop];
    return typeof value === "function" ? value.bind(instance) : value;
  },
});

export async function checkDb() {
  try {
    await getSql()`SELECT 1`;
    return true;
  } catch (error) {
    console.error("DB ERROR:", error);
    return false;
  }
}
