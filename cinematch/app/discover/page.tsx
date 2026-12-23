"use client";

import { useEffect, useRef, useState } from "react";

type Film = {
  id: string;
  title: string;
  release_year: number;
  genres: string[];
  language: string;
  content_rating: string;
  overview: string;
  poster_url: string | null;
  availability: Record<string, unknown>;
};

const GENRES = [
  "Action",
  "Adventure",
  "Animation",
  "Comedy",
  "Crime",
  "Documentary",
  "Drama",
  "Family",
  "Fantasy",
  "History",
  "Horror",
  "Music",
  "Mystery",
  "Romance",
  "Sci-Fi",
  "TV Movie",
  "Thriller",
  "War",
  "Western",
];

export default function DiscoverPage() {
  const [films, setFilms] = useState<Film[]>([]);
  const [index, setIndex] = useState(0);
  const [page, setPage] = useState(1);
  const [selectedGenres, setSelectedGenres] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [voting, setVoting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [matchBanner, setMatchBanner] = useState<string | null>(null);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [clipLoading, setClipLoading] = useState(false);
  const [clipPlaying, setClipPlaying] = useState(false);
  const [clipMessage, setClipMessage] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const clipEndRef = useRef<number | null>(null);
  const clipTimerRef = useRef<number | null>(null);

  function stopClip(clearUrl = false) {
    clipEndRef.current = null;
    if (clipTimerRef.current !== null) {
      window.clearTimeout(clipTimerRef.current);
      clipTimerRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.pause();
    }
    setClipPlaying(false);
    if (clearUrl) {
      setPreviewUrl(null);
      setClipMessage(null);
    }
  }

  function playPreviewSegment(video: HTMLVideoElement) {
    const duration = video.duration;
    if (!Number.isFinite(duration) || duration <= 0) {
      setClipMessage("This preview has no playable duration.");
      return;
    }

    const segmentLength = Math.min(9, duration);
    const start = Math.min(12, Math.max(0, duration - segmentLength));
    clipEndRef.current = start + segmentLength;

    if (duration < 9) {
      setClipMessage(`This preview is only ${duration.toFixed(1)} seconds long.`);
    }

    video.currentTime = start;
    setClipPlaying(true);
    if (clipTimerRef.current !== null) {
      window.clearTimeout(clipTimerRef.current);
    }
    clipTimerRef.current = window.setTimeout(() => {
      clipTimerRef.current = null;
      clipEndRef.current = null;
      video.pause();
      setClipPlaying(false);
    }, segmentLength * 1000);

    video.play().catch(() => {
      clipEndRef.current = null;
      if (clipTimerRef.current !== null) {
        window.clearTimeout(clipTimerRef.current);
        clipTimerRef.current = null;
      }
      setClipPlaying(false);
      setClipMessage("Could not start preview playback. Please try again.");
    });
  }

  function handleVideoTimeUpdate() {
    const video = videoRef.current;
    const clipEnd = clipEndRef.current;
    if (video && clipEnd !== null && video.currentTime >= clipEnd) {
      clipEndRef.current = null;
      if (clipTimerRef.current !== null) {
        window.clearTimeout(clipTimerRef.current);
        clipTimerRef.current = null;
      }
      video.pause();
      setClipPlaying(false);
    }
  }

  async function fetchDeck(targetPage: number, genres = selectedGenres) {
    setLoading(true);
    setError(null);
    stopClip(true);

    try {
      const params = new URLSearchParams({
        page: String(targetPage),
        region: "FR",
      });
      if (genres.length > 0) params.set("genres", genres.join(","));

      const res = await fetch(`/api/films?${params.toString()}`);
      let data: { error?: string; films?: Film[] };
      try {
        data = await res.json();
      } catch {
        throw new Error(
          `Film service returned an invalid response (HTTP ${res.status})`
        );
      }

      if (!res.ok) {
        throw new Error(data.error || "Failed to fetch films from TMDB");
      }

      const incoming: Film[] = Array.isArray(data.films) ? data.films : [];
      setFilms(incoming);
      setIndex(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load films");
      setFilms([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchDeck(page, selectedGenres);
    return () => {
      stopClip(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, selectedGenres]);

  const currentFilm = films[index] ?? null;
  const genreSelector = (
    <section aria-label="Movie categories" className="space-y-2">
      <p className="text-sm font-medium text-zinc-300">
        Browse by category
        {selectedGenres.length > 0 && (
          <span className="ml-2 font-normal text-zinc-500">
            ({selectedGenres.join(", ")})
          </span>
        )}
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          aria-pressed={selectedGenres.length === 0}
          onClick={() => {
            setSelectedGenres([]);
            setPage(1);
          }}
          className={`rounded-full px-3 py-1.5 text-xs font-medium ${
            selectedGenres.length === 0
              ? "bg-amber-500 text-zinc-950"
              : "border border-zinc-700 text-zinc-300 hover:border-zinc-500"
          }`}
        >
          For You
        </button>
        {GENRES.map((genre) => (
          <button
            key={genre}
            type="button"
            aria-pressed={selectedGenres.includes(genre)}
            onClick={() => {
              setSelectedGenres((current) =>
                current.includes(genre)
                  ? current.filter((item) => item !== genre)
                  : [...current, genre]
              );
              setPage(1);
            }}
            className={`rounded-full px-3 py-1.5 text-xs font-medium ${
              selectedGenres.includes(genre)
                ? "bg-amber-500 text-zinc-950"
                : "border border-zinc-700 text-zinc-300 hover:border-zinc-500"
            }`}
          >
            {genre}
          </button>
        ))}
      </div>
    </section>
  );

  async function handlePlayExtract() {
    if (!currentFilm) return;

    setClipMessage(null);

    if (previewUrl && videoRef.current) {
      playPreviewSegment(videoRef.current);
      return;
    }

    setClipLoading(true);
    try {
      const params = new URLSearchParams({
        title: currentFilm.title,
        year: String(currentFilm.release_year || ""),
      });
      const res = await fetch(`/api/preview?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "No matching preview is available.");
      }
      if (!data.previewUrl) {
        setClipMessage("No matching official preview is available for this title.");
        return;
      }

      setPreviewUrl(data.previewUrl);
    } catch {
      setClipMessage("Could not load preview clip.");
    } finally {
      setClipLoading(false);
    }
  }

  function handleVideoLoadedMetadata() {
    const el = videoRef.current;
    if (!el) return;
    playPreviewSegment(el);
  }

  async function handleVote(choice: "like" | "save" | "pass") {
    if (!currentFilm || voting) return;

    setVoting(true);
    setMatchBanner(null);
    stopClip(true);

    try {
      const res = await fetch("/api/votes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          film_id: currentFilm.id,
          choice,
          film: currentFilm,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to record vote");
      }

      if (data.matched) {
        setMatchBanner(`Matched on "${currentFilm.title}"!`);
      }

      if (index + 1 < films.length) {
        setIndex((prev) => prev + 1);
      } else {
        setPage((prev) => prev + 1);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Vote failed");
    } finally {
      setVoting(false);
    }
  }

  if (loading) {
    return (
      <main className="mx-auto max-w-2xl space-y-6 px-4 py-10">
        {genreSelector}
        <p className="text-zinc-400">Loading movies from TMDB...</p>
      </main>
    );
  }

  if (error) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-10 space-y-4">
        {genreSelector}
        <p className="text-red-400">{error}</p>
        <button type="button" onClick={() => fetchDeck(page)} className="rounded bg-zinc-800 px-4 py-2 text-sm text-white hover:bg-zinc-700">
          Retry
        </button>
      </main>
    );
  }

  if (!currentFilm) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-10 space-y-4">
        {genreSelector}
        <p className="text-zinc-300">No more movies in this batch.</p>
        <button type="button" onClick={() => setPage((prev) => prev + 1)} className="rounded bg-zinc-800 px-4 py-2 text-sm text-white hover:bg-zinc-700">
          Load Next TMDB Page
        </button>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-2xl px-4 py-8 space-y-6">
      {genreSelector}
      {matchBanner && (
        <div className="rounded border border-emerald-500/40 bg-emerald-950/60 px-4 py-3 text-sm text-emerald-200">
          {matchBanner}
        </div>
      )}

      <article className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900">
        <div className="grid gap-6 p-6 sm:grid-cols-[200px_1fr]">
          <div className="flex items-start justify-center">
            {currentFilm.poster_url ? (
              <img src={currentFilm.poster_url} alt={currentFilm.title} className="w-full max-w-[200px] rounded-lg object-cover" />
            ) : (
              <div className="flex h-72 w-full max-w-[200px] items-center justify-center rounded-lg bg-zinc-800 text-xs text-zinc-400">
                No Poster
              </div>
            )}
          </div>

          <div className="flex flex-col justify-between space-y-4">
            <div className="space-y-2">
              <div className="flex items-baseline justify-between gap-3">
                <h1 className="text-2xl font-bold text-white">{currentFilm.title}</h1>
                <span className="text-sm text-zinc-400">{currentFilm.release_year}</span>
              </div>

              <p className="text-xs uppercase tracking-wider text-zinc-400">
                {currentFilm.language} · {currentFilm.content_rating} · Page {page}
              </p>

              <p className="text-sm leading-relaxed text-zinc-300">
                {currentFilm.overview || "No synopsis available."}
              </p>
            </div>

            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handlePlayExtract}
                  disabled={clipLoading || clipPlaying}
                  className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-100 hover:bg-zinc-700 disabled:opacity-50"
                >
                  {clipLoading ? "Loading preview..." : clipPlaying ? "Playing 9s extract..." : "Play 9s Extract"}
                </button>

                {clipPlaying && (
                  <button type="button" onClick={() => stopClip(false)} className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs text-zinc-300 hover:bg-zinc-800">
                    Stop
                  </button>
                )}
              </div>

              {previewUrl && (
                <video
                  ref={videoRef}
                  src={previewUrl}
                  playsInline
                  onLoadedMetadata={handleVideoLoadedMetadata}
                  onTimeUpdate={handleVideoTimeUpdate}
                  onEnded={() => {
                    clipEndRef.current = null;
                    setClipPlaying(false);
                  }}
                  onError={() => {
                    clipEndRef.current = null;
                    setClipPlaying(false);
                    setClipMessage("This preview could not be played.");
                  }}
                  className="w-full rounded-lg bg-black"
                />
              )}

              {clipMessage && <p className="text-xs text-zinc-400">{clipMessage}</p>}

              <div className="grid grid-cols-3 gap-2 pt-2">
                <button type="button" disabled={voting} onClick={() => handleVote("pass")} className="rounded-lg bg-zinc-800 px-4 py-2.5 text-sm font-medium text-zinc-200 hover:bg-zinc-700 disabled:opacity-50">
                  Pass
                </button>
                <button type="button" disabled={voting} onClick={() => handleVote("save")} className="rounded-lg bg-amber-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-amber-500 disabled:opacity-50">
                  Save
                </button>
                <button type="button" disabled={voting} onClick={() => handleVote("like")} className="rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50">
                  Like
                </button>
              </div>
            </div>
          </div>
        </div>
      </article>
    </main>
  );
}
