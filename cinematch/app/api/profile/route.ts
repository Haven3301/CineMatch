import { randomInt } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { isRecord, isSameOriginRequest, readJsonBody } from "@/lib/security";
import { getOrCreateUserId } from "@/lib/session";

const INVITE_CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const INVITE_CODE_PATTERN = /^(?:[A-HJ-NP-Z2-9]{6}|[A-HJ-NP-Z2-9]{12})$/;

function generateInviteCode(): string {
  let code = "";
  for (let i = 0; i < 12; i++) {
    code += INVITE_CODE_CHARS[randomInt(INVITE_CODE_CHARS.length)];
  }
  return code;
}

function parseStringList(value: unknown): string[] | null {
  if (value === undefined) return [];
  if (
    !Array.isArray(value) ||
    value.length > 20 ||
    !value.every(
      (item): item is string => typeof item === "string" && item.length <= 60
    )
  ) {
    return null;
  }

  return [...new Set(value.map((item) => item.trim()).filter(Boolean))];
}

function isUniqueViolation(error: unknown): boolean {
  return (
    isRecord(error) &&
    "code" in error &&
    error.code === "23505"
  );
}

async function getUserSessionInfo(userId: string) {
  const res = await pool.query(
    `
    SELECT s.id, s.invite_code
    FROM session_members sm
    JOIN sessions s ON s.id = sm.session_id
    WHERE sm.user_id = $1
    ORDER BY sm.joined_at DESC
    LIMIT 1
    `,
    [userId]
  );
  return res.rows[0] ?? null;
}

export async function GET() {
  try {
    const userId = await getOrCreateUserId();

    let profileRes = await pool.query(
      `
      SELECT id AS user_id, display_name, country, services, genres, updated_at
      FROM profiles
      WHERE id = $1
      `,
      [userId]
    );

    if (profileRes.rows.length === 0) {
      profileRes = await pool.query(
        `
        INSERT INTO profiles (id)
        VALUES ($1)
        RETURNING id AS user_id, display_name, country, services, genres, updated_at
        `,
        [userId]
      );
    }

    const session = await getUserSessionInfo(userId);

    return NextResponse.json(
      {
        userId,
        profile: profileRes.rows[0],
        session,
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
   }
   
   catch (err) {
    console.error("GET /api/profile error:", err);
    return NextResponse.json(
      { error: "Failed to load profile" },
      { status: 500 }
    );
   }
  }   


export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  try {
    const parsed = await readJsonBody(req, 16 * 1024);
    if (!parsed.ok) {
      return NextResponse.json(
        { error: "Invalid request body" },
        { status: parsed.status }
      );
    }
    const body = parsed.value;
    if (!isRecord(body)) {
      return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
    }

    const services = parseStringList(body.services);
    const genres = parseStringList(body.genres);
    const country =
      typeof body.country === "string" && body.country.trim()
        ? body.country.trim().toUpperCase()
        : "FR";
    const displayName =
      typeof body.display_name === "string" && body.display_name.trim()
        ? body.display_name.trim().slice(0, 40)
        : "Guest";
    const inviteCode =
      typeof body.invite_code === "string"
        ? body.invite_code.trim().toUpperCase()
        : "";

    if (
      !services ||
      !genres ||
      country.length > 4 ||
      !/^[A-Z]{2,4}$/.test(country) ||
      (body.invite_code !== undefined &&
        !INVITE_CODE_PATTERN.test(inviteCode))
    ) {
      return NextResponse.json({ error: "Invalid profile data" }, { status: 400 });
    }

    const userId = await getOrCreateUserId();

    const profileRes = await pool.query(
      `
      INSERT INTO profiles (id, display_name, country, services, genres, updated_at)
      VALUES ($1, $2, $3, $4::text[], $5::text[], now())
      ON CONFLICT (id) DO UPDATE SET
        display_name = EXCLUDED.display_name,
        country = EXCLUDED.country,
        services = EXCLUDED.services,
        genres = EXCLUDED.genres,
        updated_at = now()
      RETURNING id AS user_id, display_name, country, services, genres, updated_at
      `,
      [userId, displayName, country, services, genres]
    );

    let session = await getUserSessionInfo(userId);

    // Join an existing room via invite_code
    if (inviteCode) {
      const found = await pool.query(
        `SELECT id, invite_code FROM sessions WHERE invite_code = $1`,
        [inviteCode]
      );

      if (found.rows.length === 0) {
        return NextResponse.json(
          { error: "Invite code not found" },
          { status: 404 }
        );
      }

      const targetSession = found.rows[0];
      await pool.query(
        `
        INSERT INTO session_members (session_id, user_id)
        VALUES ($1, $2)
        ON CONFLICT (session_id, user_id) DO NOTHING
        `,
        [targetSession.id, userId]
      );
      session = targetSession;
    } else if (body.create_session === true || !session) {
      // Create a new session if requested or if user isn't in one yet
      let createdSession = null;
      for (let attempt = 0; attempt < 5; attempt++) {
        const code = generateInviteCode();
        try {
          const ins = await pool.query(
            `INSERT INTO sessions (invite_code, created_by)
             VALUES ($1, $2)
             RETURNING id, invite_code`,
            [code, userId]
          );
          createdSession = ins.rows[0];
          break;
        } catch (error) {
          if (!isUniqueViolation(error)) throw error;
        }
      }

      if (!createdSession) {
        return NextResponse.json(
          { error: "Could not generate unique invite code" },
          { status: 500 }
        );
      }

      await pool.query(
        `
        INSERT INTO session_members (session_id, user_id)
        VALUES ($1, $2)
        ON CONFLICT (session_id, user_id) DO NOTHING
        `,
        [createdSession.id, userId]
      );
      session = createdSession;
    }

    return NextResponse.json({
      userId,
      profile: profileRes.rows[0],
      session,
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (err) {
    console.error("POST /api/profile error:", err);
    return NextResponse.json(
      { error: "Failed to save profile" },
      { status: 500 }
    );
  }
}