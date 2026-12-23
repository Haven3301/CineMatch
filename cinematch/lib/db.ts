import { Pool } from "pg";

const globalForPg = globalThis as unknown as {
  pgPool?: Pool;
};

const connectionString = process.env.DATABASE_URL;

export const pool =
  globalForPg.pgPool ??
  new Pool({
    connectionString,
    max: 10,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 30_000,
  });

export function assertDatabaseConfigured(): void {
  if (!connectionString) {
    throw new Error("DATABASE_URL must be configured.");
  }
}

if (process.env.NODE_ENV !== "production") {
  globalForPg.pgPool = pool;
}