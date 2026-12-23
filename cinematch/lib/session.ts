import { cookies } from "next/headers";
import { randomUUID } from "crypto";
import { assertDatabaseConfigured, pool } from "./db";

const COOKIE_NAME = "cinematch_uid";
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getOrCreateUserId(): Promise<string> {
  assertDatabaseConfigured();
  const cookieStore = await cookies();
  const existing = cookieStore.get(COOKIE_NAME)?.value;

  if (existing && UUID_PATTERN.test(existing)) {
    const res = await pool.query("SELECT id FROM users WHERE id = $1", [
      existing,
    ]);
    if (res.rows.length > 0) {
      return existing;
    }
  }

  const token = randomUUID();
  const placeholderEmail = `guest-${token}@cinematch.local`;
  const placeholderPasswordHash = `guest:${token}`;

  const created = await pool.query(
    `INSERT INTO users (email, password_hash)
     VALUES ($1, $2)
     RETURNING id`,
    [placeholderEmail, placeholderPasswordHash]
  );
  const userId: string = created.rows[0].id;

  cookieStore.set(COOKIE_NAME, userId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });

  return userId;
}