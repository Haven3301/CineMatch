import { NextRequest, NextResponse } from "next/server";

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

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const page = searchParams.get("page") || "1";
  const region = searchParams.get("region") || "FR";

  const bearer = process.env.TMDB_READ_ACCESS_TOKEN;
  const apiKey = process.env.TMDB_API_KEY;

  if (!bearer && !apiKey) {
    return NextResponse.json(
      { error: "Missing TMDB_READ_ACCESS_TOKEN or TMDB_API_KEY in .env.local" },
      { status: 500 }
    );
  }

  const url = new URL("https://api.themoviedb.org/3/discover/movie");
  url.searchParams.set("page", page);
  url.searchParams.set("region", region);
  url.searchParams.set("language", "en-US");
  url.searchParams.set("include_adult", "false");
  if (apiKey && !bearer) {
    url.searchParams.set("api_key", apiKey);
  }

  const tmdbRes = await fetch(url.toString(), {
    headers: bearer
      ? { Authorization: `Bearer ${bearer}`, accept: "application/json" }
      : { accept: "application/json" },
    cache: "no-store",
  });

  if (!tmdbRes.ok) {
    const errText = await tmdbRes.text();
    return NextResponse.json(
      { error: `TMDB request failed (${tmdbRes.status}): ${errText.slice(0, 200)}` },
      { status: tmdbRes.status }
    );
  }

  const tmdbData = await tmdbRes.json();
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

  return NextResponse.json({ films, page: Number(page) });
}