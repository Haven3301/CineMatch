import { Pool } from "pg";

const globalForPg = globalThis as unknown as {
  pgPool?: Pool;
};

const connectionString =
  process.env.DATABASE_URL ||
  (process.env.NODE_ENV === "development"
    ? "postgresql://cinematch:cinematch_dev_password@localhost:5433/cinematch"
    : undefined);

export const pool =
  globalForPg.pgPool ??
  new Pool({
    connectionString,
    max: 10,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 30_000,
  });

export function assertDatabaseConfigured(): void {
  if (!process.env.DATABASE_URL && process.env.NODE_ENV !== "development") {
    throw new Error("DATABASE_URL must be configured outside development.");
  }
}

if (process.env.NODE_ENV !== "production") {
  globalForPg.pgPool = pool;
}