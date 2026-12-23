import { NextRequest, NextResponse } from "next/server";

function normalizeTitle(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const title = searchParams.get("title")?.trim();
  const year = searchParams.get("year")?.trim();

  if (!title) {
    return NextResponse.json({ error: "Movie title is required" }, { status: 400 });
  }

  const query = encodeURIComponent(`${title} ${year || ""}`.trim());
  const response = await fetch(
    `https://itunes.apple.com/search?media=movie&entity=movie&country=FR&limit=12&term=${query}`,
    { cache: "no-store" }
  );

  if (!response.ok) {
    return NextResponse.json(
      { error: "Could not load movie previews" },
      { status: 502 }
    );
  }

  const data = await response.json();
  const normalizedTitle = normalizeTitle(title);
  const results = Array.isArray(data.results) ? data.results : [];

  const exactMatch = results.find((item: { previewUrl?: string; trackName?: string }) => {
    return (
      typeof item.previewUrl === "string" &&
      typeof item.trackName === "string" &&
      normalizeTitle(item.trackName) === normalizedTitle
    );
  });

  const partialMatch = exactMatch
    ? null
    : results.find((item: { previewUrl?: string; trackName?: string }) => {
        return (
          typeof item.previewUrl === "string" &&
          typeof item.trackName === "string" &&
          normalizeTitle(item.trackName).includes(normalizedTitle)
        );
      });

  const hit = exactMatch || partialMatch;
  if (!hit?.previewUrl) {
    return NextResponse.json(
      { error: "No matching official preview is available for this title." },
      { status: 404 }
    );
  }

  return NextResponse.json({ previewUrl: hit.previewUrl });
}
