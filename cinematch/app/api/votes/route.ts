import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { isRecord, isSameOriginRequest, readJsonBody } from "@/lib/security";
import { getOrCreateUserId } from "@/lib/session";

function getStoredFilmId(tmdbId: string): string {
  // Map TMDB's numeric IDs into a stable UUID namespace in the existing schema.
  return `00000000-0000-5000-8000-${tmdbId.padStart(12, "0")}`;
}

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  try {
    const parsed = await readJsonBody(request, 32 * 1024);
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

    const filmId = typeof body.film_id === "string" ? body.film_id.trim() : "";
    const choice = body.choice;
    const film = body.film;

    if (
      !/^\d{1,12}$/.test(filmId) ||
      typeof choice !== "string" ||
      !["like", "save", "pass"].includes(choice) ||
      !isRecord(film) ||
      film.id !== filmId ||
      typeof film.title !== "string" ||
      !film.title.trim() ||
      film.title.length > 200 ||
      typeof film.release_year !== "number" ||
      !Number.isInteger(film.release_year) ||
      film.release_year < 0 ||
      film.release_year > 9999 ||
      !Array.isArray(film.genres) ||
      film.genres.length > 20 ||
      !film.genres.every(
        (genre): genre is string =>
          typeof genre === "string" && genre.length <= 60
      ) ||
      (film.language !== undefined &&
        (typeof film.language !== "string" || film.language.length > 10)) ||
      (film.content_rating !== undefined &&
        (typeof film.content_rating !== "string" ||
          film.content_rating.length > 20)) ||
      (film.overview !== undefined &&
        (typeof film.overview !== "string" || film.overview.length > 10_000)) ||
      (film.poster_url !== null &&
        film.poster_url !== undefined &&
        !isTmdbPosterUrl(film.poster_url)) ||
      (film.availability !== undefined && !isRecord(film.availability))
    ) {
      return NextResponse.json(
        { error: "Invalid vote or film details" },
        { status: 400 }
      );
    }

    const userId = await getOrCreateUserId();
    const databaseFilmId = getStoredFilmId(filmId);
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
        film.title.trim(),
        film.release_year,
        film.genres,
        typeof film.language === "string" ? film.language : "en",
        typeof film.content_rating === "string" ? film.content_rating : "PG-13",
        typeof film.poster_url === "string" ? film.poster_url : null,
        typeof film.overview === "string" ? film.overview : "",
        JSON.stringify(film.availability ?? {}),
      ]
    );
    const savedFilmId: string = filmRes.rows[0].id;

    await pool.query(
      `INSERT INTO votes (user_id, film_id, choice)
       VALUES ($1::uuid, $2::uuid, $3)
       ON CONFLICT (user_id, film_id)
       DO UPDATE SET choice = EXCLUDED.choice`,
      [userId, savedFilmId, choice]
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
        [savedFilmId, userId]
      );
      matched = matchRes.rows.length > 0;
    }

    return NextResponse.json(
      { ok: true, matched },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (err) {
    console.error("POST /api/votes failed:", err);
    return NextResponse.json({ error: "Failed to save vote" }, { status: 500 });
  }
}

function isTmdbPosterUrl(value: unknown): boolean {
  if (typeof value !== "string") return false;

  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      url.hostname === "image.tmdb.org" &&
      url.pathname.startsWith("/t/p/w500/")
    );
  } catch {
    return false;
  }
}