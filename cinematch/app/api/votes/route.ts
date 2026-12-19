import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { getOrCreateUserId } from "@/lib/session";

function getStoredFilmId(tmdbId: string): string {
  // Map TMDB's numeric IDs into a stable UUID namespace in the existing schema.
  return `00000000-0000-5000-8000-${tmdbId.padStart(12, "0")}`;
}

export async function POST(request: NextRequest) {
  try {
    const userId = await getOrCreateUserId();
    const body = await request.json();
    const filmId = typeof body.film_id === "string" ? body.film_id.trim() : "";
    const choice = body.choice;

    if (!filmId || !["like", "save", "pass"].includes(choice)) {
      return NextResponse.json(
        { error: "Invalid film_id or choice" },
        { status: 400 }
      );
    }

    let databaseFilmId = filmId;
    const film = body.film;
    if (film && typeof film === "object" && film.id === filmId) {
      if (
        typeof film.title !== "string" ||
        typeof film.release_year !== "number" ||
        !/^\d{1,12}$/.test(filmId) ||
        !Array.isArray(film.genres) ||
        !film.genres.every((genre: unknown) => typeof genre === "string")
      ) {
        return NextResponse.json({ error: "Invalid film details" }, { status: 400 });
      }

      databaseFilmId = getStoredFilmId(filmId);
      const filmRes = await pool.query(
        `INSERT INTO films (
           id, title, release_year, genres, language, content_rating,
           poster_url, overview, availability
         )
         VALUES ($1::uuid, $2, $3, $4::text[], $5, $6, $7, $8, $9::jsonb)
         ON CONFLICT (id) DO UPDATE SET
           title = EXCLUDED.title,
           release_year = EXCLUDED.release_year,
           genres = EXCLUDED.genres,
           language = EXCLUDED.language,
           content_rating = EXCLUDED.content_rating,
           poster_url = EXCLUDED.poster_url,
           overview = EXCLUDED.overview,
           availability = EXCLUDED.availability
         RETURNING id`,
        [
          databaseFilmId,
          film.title,
          film.release_year,
          film.genres,
          typeof film.language === "string" ? film.language : "en",
          typeof film.content_rating === "string" ? film.content_rating : "PG-13",
          typeof film.poster_url === "string" ? film.poster_url : null,
          typeof film.overview === "string" ? film.overview : "",
          JSON.stringify(film.availability ?? {}),
        ]
      );
      databaseFilmId = filmRes.rows[0].id;
    }

    await pool.query(
      `INSERT INTO votes (user_id, film_id, choice)
       VALUES ($1::uuid, $2::uuid, $3)
       ON CONFLICT (user_id, film_id)
       DO UPDATE SET choice = EXCLUDED.choice`,
      [userId, databaseFilmId, choice]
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
        [databaseFilmId, userId]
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