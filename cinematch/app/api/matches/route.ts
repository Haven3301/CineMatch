import { NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { getOrCreateUserId } from "@/lib/session";

export async function GET() {
  try {
    const userId = await getOrCreateUserId();

    const sessionRes = await pool.query(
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

    const session = sessionRes.rows[0] ?? null;

    if (!session) {
      const fallbackRes = await pool.query(
        `
        SELECT DISTINCT
          f.id,
          f.title,
          f.release_year,
          f.genres,
          f.language,
          f.content_rating,
          f.overview,
          f.availability,
          v_self.choice AS my_choice,
          v_other.choice AS partner_choice
        FROM votes v_self
        JOIN votes v_other
          ON v_other.film_id = v_self.film_id
         AND v_other.user_id <> v_self.user_id
         AND v_other.choice IN ('like', 'save')
        JOIN films f
          ON f.id = v_self.film_id
        WHERE v_self.user_id = $1
          AND v_self.choice IN ('like', 'save')
        ORDER BY f.title ASC
        `,
        [userId]
      );

      return NextResponse.json({
        session: null,
        invite_code: null,
        partner_name: null,
        partnerCount: 0,
        partners: [],
        matches: fallbackRes.rows,
      }, { headers: { "Cache-Control": "private, no-store" } });
    }

    const membersRes = await pool.query(
      `
      SELECT sm.user_id, COALESCE(p.display_name, 'Guest') AS display_name
      FROM session_members sm
      LEFT JOIN profiles p ON p.id = sm.user_id
      WHERE sm.session_id = $1 AND sm.user_id <> $2
      `,
      [session.id, userId]
    );

    const matchesRes = await pool.query(
      `
      SELECT DISTINCT
        f.id,
        f.title,
        f.release_year,
        f.genres,
        f.language,
        f.content_rating,
        f.overview,
        f.availability,
        v_self.choice AS my_choice,
        v_other.choice AS partner_choice
      FROM votes v_self
      JOIN session_members sm_self
        ON sm_self.user_id = v_self.user_id
       AND sm_self.session_id = $1
      JOIN session_members sm_other
        ON sm_other.session_id = $1
       AND sm_other.user_id <> v_self.user_id
      JOIN votes v_other
        ON v_other.user_id = sm_other.user_id
       AND v_other.film_id = v_self.film_id
       AND v_other.choice IN ('like', 'save')
      JOIN films f
        ON f.id = v_self.film_id
      WHERE v_self.user_id = $2
        AND v_self.choice IN ('like', 'save')
      ORDER BY f.title ASC
      `,
      [session.id, userId]
    );

    return NextResponse.json({
      session,
      invite_code: session.invite_code,
      partner_name: membersRes.rows[0]?.display_name ?? null,
      partnerCount: membersRes.rows.length,
      partners: membersRes.rows,
      matches: matchesRes.rows,
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (err) {
    console.error("GET /api/matches error:", err);
    return NextResponse.json(
      { error: "Failed to load matches" },
      { status: 500 }
    );
  }
}