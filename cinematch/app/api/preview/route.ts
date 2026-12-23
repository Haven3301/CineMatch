import { NextRequest, NextResponse } from "next/server";

function normalizeTitle(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function isApplePreviewResult(
  value: unknown
): value is { previewUrl: string; trackName: string } {
  if (
    typeof value !== "object" ||
    value === null ||
    !("previewUrl" in value) ||
    !("trackName" in value) ||
    typeof value.previewUrl !== "string" ||
    typeof value.trackName !== "string"
  ) {
    return false;
  }

  try {
    const url = new URL(value.previewUrl);
    return url.protocol === "https:" && url.hostname.endsWith(".apple.com");
  } catch {
    return false;
  }
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const title = searchParams.get("title")?.trim();
  const year = searchParams.get("year")?.trim();

  if (!title || title.length > 120 || /[\u0000-\u001f]/.test(title)) {
    return NextResponse.json({ error: "Invalid movie title" }, { status: 400 });
  }
  if (year && !/^\d{4}$/.test(year)) {
    return NextResponse.json({ error: "Invalid release year" }, { status: 400 });
  }

  const searchUrl = new URL("https://itunes.apple.com/search");
  searchUrl.searchParams.set("media", "movie");
  searchUrl.searchParams.set("entity", "movie");
  searchUrl.searchParams.set("country", "FR");
  searchUrl.searchParams.set("limit", "12");
  searchUrl.searchParams.set("term", `${title} ${year || ""}`.trim());

  let data: unknown;
  try {
    const response = await fetch(searchUrl, {
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) {
      return NextResponse.json(
        { error: "Could not load movie previews" },
        { status: 502 }
      );
    }
    data = await response.json();
  } catch {
    return NextResponse.json(
      { error: "Could not load movie previews" },
      { status: 502 }
    );
  }

  const normalizedTitle = normalizeTitle(title);
  const results =
    typeof data === "object" &&
    data !== null &&
    "results" in data &&
    Array.isArray(data.results)
      ? data.results
      : [];

  const candidates = results.filter(isApplePreviewResult);
  const match =
    candidates.find(
      (item) => normalizeTitle(item.trackName) === normalizedTitle
    ) ??
    candidates.find((item) =>
      normalizeTitle(item.trackName).includes(normalizedTitle)
    );

  if (!match) {
    return NextResponse.json(
      { error: "No matching official preview is available for this title." },
      { status: 404 }
    );
  }

  return NextResponse.json({ previewUrl: match.previewUrl });
}
