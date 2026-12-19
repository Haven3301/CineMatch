import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { pool } from "@/lib/db";

export async function POST(request: NextRequest) {
  try {
    const cookieStore = await cookies();
    const userId = cookieStore.get("cinematch_uid")?.value?.trim();

    if (!userId) {
      return NextResponse.json({ error: "Missing session cookie" }, { status: 401 });
    }

    const body = await request.json();
    const filmId = typeof body.film_id === "string" ? body.film_id.trim() : "";
    const choice = body.choice;

    if (!filmId || !["like", "save", "pass"].includes(choice)) {
      return NextResponse.json(
        { error: "Invalid film_id or choice" },
        { status: 400 }
      );
    }

    await pool.query(
      `INSERT INTO votes (user_id, film_id, choice)
       VALUES ($1::uuid, $2::uuid, $3)
       ON CONFLICT (user_id, film_id)
       DO UPDATE SET choice = EXCLUDED.choice`,
      [userId, filmId, choice]
    );

    let matched = false;
    if (choice !== "pass") {
      const matchRes = await pool.query(
        `SELECT 1
         FROM votes
         WHERE film_id = $1::uuid
           AND user_id <> $2::uuid
           AND choice IN ('like', 'save')
         LIMIT 1`,
        [filmId, userId]
      );
      matched = matchRes.rows.length > 0;
    }

    return NextResponse.json({ ok: true, matched });
  } catch (err) {
    console.error("POST /api/votes failed:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save vote" },
      { status: 500 }
    );
  }
}