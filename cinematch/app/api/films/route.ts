import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { getOrCreateUserId } from "@/lib/session";

const TMDB_GENRES: Record<number, string> = {
  28: "Action",
  12: "Adventure",
  16: "Animation",
  35: "Comedy",
  80: "Crime",
  99: "Documentary",
  18: "Drama",
  10751: "Family",
  14: "Fantasy",
  36: "History",
  27: "Horror",
  10402: "Music",
  9648: "Mystery",
  10749: "Romance",
  878: "Sci-Fi",
  10770: "TV Movie",
  53: "Thriller",
  10752: "War",
  37: "Western",
};

const TMDB_GENRE_IDS: Record<string, number> = Object.fromEntries(
  Object.entries(TMDB_GENRES).map(([id, genre]) => [genre, Number(id)])
);

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const pageParam = searchParams.get("page") || "1";
  const region = (searchParams.get("region") || "FR").toUpperCase();
  const genresParam = searchParams.get("genres") || "";
  const page = Number(pageParam);

  if (!/^\d{1,3}$/.test(pageParam) || page < 1 || page > 500) {
    return NextResponse.json({ error: "Invalid page number" }, { status: 400 });
  }
  if (!/^[A-Z]{2}$/.test(region)) {
    return NextResponse.json({ error: "Invalid region" }, { status: 400 });
  }
  if (genresParam.length > 400) {
    return NextResponse.json({ error: "Too many movie genres" }, { status: 400 });
  }

  const selectedGenres = [
    ...new Set([
      ...searchParams.getAll("genre"),
      ...genresParam
        .split(",")
        .map((genre) => genre.trim())
        .filter(Boolean),
    ]),
  ];
  if (selectedGenres.length > Object.keys(TMDB_GENRE_IDS).length) {
    return NextResponse.json({ error: "Too many movie genres" }, { status: 400 });
  }

  const bearer = process.env.TMDB_READ_ACCESS_TOKEN;
  const apiKey = process.env.TMDB_API_KEY;

  if (!bearer && !apiKey) {
    return NextResponse.json(
      { error: "Missing TMDB_READ_ACCESS_TOKEN or TMDB_API_KEY in .env.local" },
      { status: 500 }
    );
  }

  const url = new URL("https://api.themoviedb.org/3/discover/movie");
  url.searchParams.set("page", String(page));
  url.searchParams.set("region", region);
  url.searchParams.set("language", "en-US");
  url.searchParams.set("include_adult", "false");

  if (selectedGenres.length > 0) {
    const genreIds = [
      ...new Set(
        selectedGenres.map((genre) => TMDB_GENRE_IDS[genre]).filter(
          (id): id is number => id !== undefined
        )
      ),
    ];
    if (genreIds.length !== selectedGenres.length) {
      return NextResponse.json({ error: "Unknown movie genre" }, { status: 400 });
    }
    url.searchParams.set("with_genres", genreIds.join("|"));
  } else {
    let profileGenres: string[] | null;
    try {
      const userId = await getOrCreateUserId();
      const profileRes = await pool.query<{ genres: string[] | null }>(
        "SELECT genres FROM profiles WHERE id = $1",
        [userId]
      );
      profileGenres = profileRes.rows[0]?.genres ?? [];
    } catch (error) {
      console.error("GET /api/films profile lookup failed:", error);
      return NextResponse.json(
        {
          error:
            "Movie preferences are unavailable. Check the database configuration.",
        },
        { status: 503 }
      );
    }

    const genreIds = [
      ...new Set(
        (profileGenres ?? [])
          .map((genre) => TMDB_GENRE_IDS[genre])
          .filter((id): id is number => id !== undefined)
      ),
    ];
    if (genreIds.length > 0) {
      url.searchParams.set("with_genres", genreIds.join("|"));
    }
  }

  if (apiKey && !bearer) {
    url.searchParams.set("api_key", apiKey);
  }

  let tmdbRes: Response;
  try {
    tmdbRes = await fetch(url.toString(), {
      headers: bearer
        ? { Authorization: `Bearer ${bearer}`, accept: "application/json" }
        : { accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return NextResponse.json({ error: "TMDB request timed out or failed" }, { status: 502 });
  }

  if (!tmdbRes.ok) {
    return NextResponse.json(
      { error: `TMDB request failed (${tmdbRes.status})` },
      { status: 502 }
    );
  }

  let tmdbData: { results?: unknown };
  try {
    tmdbData = await tmdbRes.json();
  } catch {
    return NextResponse.json({ error: "Invalid response from TMDB" }, { status: 502 });
  }
  const results = Array.isArray(tmdbData.results) ? tmdbData.results : [];

  const films = results.map((m: Record<string, unknown>) => ({
    id: String(m.id),
    title: String(m.title || m.original_title || "Untitled"),
    release_year: typeof m.release_date === "string" && m.release_date.length >= 4
      ? Number(m.release_date.slice(0, 4))
      : 0,
    genres: Array.isArray(m.genre_ids)
      ? m.genre_ids.map((gid) => TMDB_GENRES[Number(gid)] || String(gid))
      : [],
    language: String(m.original_language || "en"),
    content_rating: m.adult ? "R" : "PG-13",
    overview: String(m.overview || ""),
    poster_url: typeof m.poster_path === "string" && m.poster_path
      ? `https://image.tmdb.org/t/p/w500${m.poster_path}`
      : null,
    availability: {},
  }));

  return NextResponse.json({ films, page });
}