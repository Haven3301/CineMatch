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

export default function DiscoverPage() {
  const [films, setFilms] = useState<Film[]>([]);
  const [index, setIndex] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [voting, setVoting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [matchBanner, setMatchBanner] = useState<string | null>(null);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [clipLoading, setClipLoading] = useState(false);
  const [clipPlaying, setClipPlaying] = useState(false);
  const [clipMessage, setClipMessage] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const stopTimerRef = useRef<number | null>(null);

  function stopClip(clearUrl = false) {
    if (stopTimerRef.current !== null) {
      window.clearTimeout(stopTimerRef.current);
      stopTimerRef.current = null;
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

  async function fetchDeck(targetPage: number) {
    setLoading(true);
    setError(null);
    stopClip(true);

    try {
      const res = await fetch(`/api/films?page=${encodeURIComponent(String(targetPage))}&region=FR`);
      const data = await res.json();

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
    fetchDeck(page);
    return () => {
      stopClip(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  const currentFilm = films[index] ?? null;

  async function handlePlayExtract() {
    if (!currentFilm) return;

    stopClip(false);
    setClipMessage(null);

    if (previewUrl && videoRef.current) {
      videoRef.current.currentTime = 12;
      setClipPlaying(true);
      await videoRef.current.play().catch(() => {});
      stopTimerRef.current = window.setTimeout(() => {
        stopClip(false);
      }, 9000);
      return;
    }

    setClipLoading(true);
    try {
      const query = encodeURIComponent(`${currentFilm.title} ${currentFilm.release_year || ""}`.trim());
      const res = await fetch(`https://itunes.apple.com/search?media=movie&entity=movie&country=FR&limit=3&term=${query}`);
      const data = await res.json();
      const hit = Array.isArray(data.results)
        ? data.results.find((item: { previewUrl?: string }) => item.previewUrl)
        : null;

      if (!hit?.previewUrl) {
        setClipMessage("No short preview clip available for this title.");
        return;
      }

      setPreviewUrl(hit.previewUrl);
      setClipPlaying(true);
    } catch {
      setClipMessage("Could not load preview clip.");
    } finally {
      setClipLoading(false);
    }
  }

  function handleVideoLoadedMetadata() {
    const el = videoRef.current;
    if (!el) return;
    el.currentTime = el.duration > 22 ? 12 : 0;
    el.play().catch(() => {});

    if (stopTimerRef.current !== null) {
      window.clearTimeout(stopTimerRef.current);
    }
    stopTimerRef.current = window.setTimeout(() => {
      stopClip(false);
    }, 9000);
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
      <main className="mx-auto max-w-2xl px-4 py-10">
        <p className="text-zinc-400">Loading movies from TMDB...</p>
      </main>
    );
  }

  if (error) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-10 space-y-4">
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
        <p className="text-zinc-300">No more movies in this batch.</p>
        <button type="button" onClick={() => setPage((prev) => prev + 1)} className="rounded bg-zinc-800 px-4 py-2 text-sm text-white hover:bg-zinc-700">
          Load Next TMDB Page
        </button>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-2xl px-4 py-8 space-y-6">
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
                  disabled={clipLoading}
                  className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-100 hover:bg-zinc-700 disabled:opacity-50"
                >
                  {clipLoading ? "Loading clip..." : clipPlaying ? "Playing ~9s clip..." : "Play 9s Extract"}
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
                  controls
                  playsInline
                  onLoadedMetadata={handleVideoLoadedMetadata}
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
