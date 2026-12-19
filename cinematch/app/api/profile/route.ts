import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { getOrCreateUserId } from "@/lib/session";

function generateInviteCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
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

    return NextResponse.json({
      userId,
      profile: profileRes.rows[0],
      session,
    });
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
  try {
    const userId = await getOrCreateUserId();
    const body = await req.json();

    const displayName =
      typeof body.display_name === "string" && body.display_name.trim()
        ? body.display_name.trim().slice(0, 40)
        : "Guest";
    const country =
      typeof body.country === "string" && body.country.trim()
        ? body.country.trim().toUpperCase().slice(0, 4)
        : "FR";
    const services = Array.isArray(body.services) ? body.services : [];
    const genres = Array.isArray(body.genres) ? body.genres : [];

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
    if (typeof body.invite_code === "string" && body.invite_code.trim()) {
      const normalizedCode = body.invite_code.trim().toUpperCase();
      const found = await pool.query(
        `SELECT id, invite_code FROM sessions WHERE invite_code = $1`,
        [normalizedCode]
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
        } catch {
          // Retry on rare invite_code collision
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
    });
  } catch (err) {
    console.error("POST /api/profile error:", err);
    return NextResponse.json(
      { error: "Failed to save profile" },
      { status: 500 }
    );
  }
}