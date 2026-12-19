"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export default function DeckFinishedPanel({
  onRestart,
}: {
  onRestart: () => void;
}) {
  const router = useRouter();
  const [secondsLeft, setSecondsLeft] = useState(6);
  const [autoRedirect, setAutoRedirect] = useState(true);

  useEffect(() => {
    if (!autoRedirect) return;
    if (secondsLeft <= 0) {
      router.push("/matches");
      return;
    }
    const timer = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [autoRedirect, secondsLeft, router]);

  return (
    <section className="mx-auto flex min-h-[65vh] max-w-md flex-col items-center justify-center rounded-3xl border border-zinc-800/90 bg-zinc-900/80 p-8 text-center shadow-2xl backdrop-blur">
      <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-300">
        Session Complete
      </span>

      <h2 className="mt-4 text-2xl font-bold tracking-tight text-white">
        You&apos;ve gone through the deck
      </h2>
      <p className="mt-2 text-sm text-zinc-400">
        {autoRedirect
          ? `Heading to your matches in ${secondsLeft}s...`
          : "Auto-redirect paused. Pick where you want to go next."}
      </p>

      <div className="mt-6 flex w-full flex-col gap-2.5 sm:flex-row sm:justify-center">
        <Link
          href="/"
          className="rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2.5 text-sm font-medium text-zinc-200 transition hover:border-zinc-500 hover:bg-zinc-900"
        >
          Home
        </Link>
        <Link
          href="/matches"
          className="rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-amber-400"
        >
          View Matches
        </Link>
        <button
          type="button"
          onClick={onRestart}
          className="rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2.5 text-sm font-medium text-zinc-300 transition hover:border-zinc-500"
        >
          Restart
        </button>
      </div>

      {autoRedirect && (
        <button
          type="button"
          onClick={() => setAutoRedirect(false)}
          className="mt-4 text-xs text-zinc-500 underline-offset-4 hover:text-zinc-300 hover:underline"
        >
          Cancel auto-redirect
        </button>
      )}
    </section>
  );
}