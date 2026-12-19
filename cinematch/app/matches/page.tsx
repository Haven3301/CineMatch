"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type MatchedFilm = {
  id: string;
  title: string;
  release_year: number;
  genres: string[];
  content_rating: string;
  overview: string;
  availability: Record<string, string[]>;
  matched_at?: string;
};

export default function MatchesPage() {
  const [matches, setMatches] = useState<MatchedFilm[]>([]);
  const [partnerName, setPartnerName] = useState<string | null>(null);
  const [sessionCode, setSessionCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadMatches() {
      try {
        const res = await fetch("/api/matches");
        if (!res.ok) return;
        const data = await res.json();
        setMatches(data.matches ?? []);
        setPartnerName(data.partner_name ?? null);
        setSessionCode(data.invite_code ?? null);
      } catch {
        // Fallback cleanly until /api/matches is wired to Postgres
      } finally {
        setLoading(false);
      }
    }
    loadMatches();
  }, []);

  if (loading) {
    return (
      <main className="flex min-h-[70vh] items-center justify-center px-6">
        <p className="text-sm text-zinc-400">Checking for matches...</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-4xl px-6 py-10 space-y-8">
      {/* Header & Session Status */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold">Your Matches</h1>
          <p className="mt-1 text-sm text-zinc-400">
            {partnerName
              ? `Films both you and ${partnerName} liked or saved.`
              : "Films you both agree on appear here once paired."}
          </p>
        </div>

        {sessionCode ? (
          <span className="inline-flex items-center gap-2 self-start rounded-full border border-zinc-800 bg-zinc-900 px-3.5 py-1.5 text-xs text-zinc-300">
            Room:{" "}
            <strong className="font-mono tracking-widest text-amber-400">
              {sessionCode}
            </strong>
          </span>
        ) : (
          <Link
            href="/profile"
            className="self-start rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:border-amber-500"
          >
            Pair in Profile →
          </Link>
        )}
      </div>

      {/* Empty State vs. Matches Grid */}
      {matches.length === 0 ? (
        <section className="flex flex-col items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-900/60 px-6 py-16 text-center">
          <h2 className="text-lg font-semibold text-zinc-100">
            No shared matches yet
          </h2>
          <p className="mt-2 max-w-md text-sm text-zinc-400">
            Keep swiping on films in Discover, and make sure both of you have
            joined the same invite code on your Profile page.
          </p>
          <div className="mt-6 flex gap-3">
            <Link
              href="/discover"
              className="rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400"
            >
              Go to Discover
            </Link>
            <Link
              href="/profile"
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-4 py-2.5 text-sm font-medium text-zinc-300 hover:border-zinc-500"
            >
              Check Pairing
            </Link>
          </div>
        </section>
      ) : (
        <section className="grid grid-cols-1 gap-6 sm:grid-cols-2">
          {matches.map((film) => {
            const platforms = film.availability?.FR ?? [];
            return (
              <article
                key={film.id}
                className="flex flex-col justify-between rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-md"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs text-amber-400">
                    <span>
                      {film.release_year} • {film.content_rating}
                    </span>
                    <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-medium text-emerald-400">
                      Match
                    </span>
                  </div>

                  <h2 className="text-xl font-bold text-white">{film.title}</h2>

                  <div className="flex flex-wrap gap-1.5">
                    {film.genres.map((genre) => (
                      <span
                        key={genre}
                        className="rounded-full bg-zinc-800 px-2.5 py-0.5 text-xs text-zinc-300"
                      >
                        {genre}
                      </span>
                    ))}
                  </div>

                  <p className="line-clamp-3 text-sm leading-relaxed text-zinc-400">
                    {film.overview}
                  </p>
                </div>

                {platforms.length > 0 && (
                  <div className="mt-5 border-t border-zinc-800 pt-3">
                    <p className="text-xs text-zinc-500">Watch on:</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {platforms.map((platform) => (
                        <span
                          key={platform}
                          className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-300"
                        >
                          {platform}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </section>
      )}
    </main>
  );
}