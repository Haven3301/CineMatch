"use client";

import { useEffect, useState } from "react";

const COUNTRIES = [
  { code: "FR", label: "France (FR)" },
  { code: "US", label: "United States (US)" },
  { code: "UK", label: "United Kingdom (UK)" },
  { code: "CA", label: "Canada (CA)" },
];

const AVAILABLE_SERVICES = [
  "Netflix",
  "Prime Video",
  "Canal+",
  "Max",
  "Disney+",
  "Hulu",
  "Paramount+",
];

const AVAILABLE_GENRES = [
  "Sci-Fi",
  "Thriller",
  "Drama",
  "Action",
  "Adventure",
  "Animation",
  "Crime",
  "Horror",
];

type ProfileActionResponse = {
  error?: string;
  session?: { id: string; invite_code: string } | null;
};

type ProfileDataResponse = ProfileActionResponse & {
  profile?: {
    display_name: string | null;
    country: string | null;
    services: string[];
    genres: string[];
  };
};

export default function ProfilePage() {
  const [displayName, setDisplayName] = useState("");
  const [country, setCountry] = useState("FR");
  const [services, setServices] = useState<string[]>(["Netflix"]);
  const [genres, setGenres] = useState<string[]>(["Sci-Fi", "Thriller"]);
  const [inviteCode, setInviteCode] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [pairStatus, setPairStatus] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      try {
        const res = await fetch("/api/profile");
        const data: ProfileDataResponse = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to load profile.");
        if (!active || !data.profile) return;

        setDisplayName(data.profile.display_name ?? "");
        setCountry(data.profile.country ?? "FR");
        setServices(data.profile.services ?? []);
        setGenres(data.profile.genres ?? []);
        setInviteCode(data.session?.invite_code ?? "");
      } catch (err) {
        if (active) {
          setStatus(err instanceof Error ? err.message : "Failed to load profile.");
        }
      }
    }

    loadProfile();
    return () => {
      active = false;
    };
  }, []);

  const toggleItem = (
    item: string,
    list: string[],
    setter: React.Dispatch<React.SetStateAction<string[]>>
  ) => {
    setter(
      list.includes(item) ? list.filter((i) => i !== item) : [...list, item]
    );
  };

  const submitProfile = async (
    extra: { create_session?: boolean; invite_code?: string } = {}
  ) => {
    const res = await fetch("/api/profile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        display_name: displayName,
        country,
        services,
        genres,
        ...extra,
      }),
    });
    const data: ProfileActionResponse = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Failed to save profile.");
    }
    return data;
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus("Saving...");
    try {
      const data = await submitProfile();
      if (data.session?.invite_code) setInviteCode(data.session.invite_code);
      setStatus("Profile saved!");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Failed to save profile.");
    }
  };

  const handleCreateInvite = async () => {
    setPairStatus("Creating invite code...");
    try {
      const data = await submitProfile({ create_session: true });
      if (!data.session?.invite_code) {
        throw new Error("The session was created but no invite code was returned.");
      }
      setInviteCode(data.session.invite_code);
      setPairStatus("Invite code created.");
    } catch (err) {
      setPairStatus(err instanceof Error ? err.message : "Failed to create invite code.");
    }
  };

  const handleJoinSession = async () => {
    if (!joinCode.trim()) {
      setPairStatus("Enter an invite code first.");
      return;
    }

    setPairStatus("Joining session...");
    try {
      const data = await submitProfile({ invite_code: joinCode });
      if (!data.session?.invite_code) {
        throw new Error("Joined the session but no invite code was returned.");
      }
      setInviteCode(data.session.invite_code);
      setPairStatus("Joined session.");
    } catch (err) {
      setPairStatus(err instanceof Error ? err.message : "Failed to join session.");
    }
  };

  return (
    <main className="mx-auto max-w-2xl px-6 py-10 space-y-8">
      <div>
        <h1 className="text-3xl font-bold">Your Profile</h1>
        <p className="mt-1 text-sm text-zinc-400">
          Set your streaming platforms and genres before swiping.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="space-y-6 rounded-2xl border border-zinc-800 bg-zinc-900 p-6"
      >
        {/* 1. Display Name */}
        <div>
          <label className="block text-sm font-medium text-zinc-300">
            Display Name
          </label>
          <input
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="e.g. Skye"
            className="mt-2 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
          />
        </div>

        {/* 2. Country */}
        <div>
          <label className="block text-sm font-medium text-zinc-300">
            Country
          </label>
          <select
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            className="mt-2 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
          >
            {COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        {/* 3. Streaming Services */}
        <div>
          <label className="block text-sm font-medium text-zinc-300">
            Streaming Services
          </label>
          <div className="mt-2 flex flex-wrap gap-2">
            {AVAILABLE_SERVICES.map((service) => {
              const active = services.includes(service);
              return (
                <button
                  key={service}
                  type="button"
                  onClick={() => toggleItem(service, services, setServices)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                    active
                      ? "bg-amber-500 text-zinc-950"
                      : "border border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-500"
                  }`}
                >
                  {service}
                </button>
              );
            })}
          </div>
        </div>

        {/* 4. Favorite Genres */}
        <div>
          <label className="block text-sm font-medium text-zinc-300">
            Favorite Genres
          </label>
          <div className="mt-2 flex flex-wrap gap-2">
            {AVAILABLE_GENRES.map((genre) => {
              const active = genres.includes(genre);
              return (
                <button
                  key={genre}
                  type="button"
                  onClick={() => toggleItem(genre, genres, setGenres)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                    active
                      ? "bg-rose-500 text-white"
                      : "border border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-500"
                  }`}
                >
                  {genre}
                </button>
              );
            })}
          </div>
        </div>

        {/* 5. Save Button */}
        <div className="flex items-center gap-4 pt-2">
          <button
            type="submit"
            className="rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400"
          >
            Save Profile
          </button>
          {status && <span className="text-sm text-zinc-400">{status}</span>}
        </div>
      </form>

      {/* 6. Partner Session Pairing */}
      <section className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900 p-6">
        <h2 className="text-lg font-semibold">Pair With a Partner</h2>
        <p className="text-sm text-zinc-400">
          Create a room code or enter your partner&apos;s code to compare votes.
        </p>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <button
            type="button"
            onClick={handleCreateInvite}
            className="rounded-lg border border-zinc-700 bg-zinc-950 px-4 py-2 text-sm font-medium hover:border-amber-500"
          >
            Generate Invite Code
          </button>
          {inviteCode && (
            <span className="rounded-lg bg-zinc-950 px-3 py-2 font-mono text-sm tracking-widest text-amber-400">
              {inviteCode}
            </span>
          )}
        </div>

        <div className="flex gap-2 pt-2">
          <input
            type="text"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            placeholder="Enter partner code"
            maxLength={6}
            className="w-44 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-sm uppercase text-zinc-100 focus:border-amber-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={handleJoinSession}
            className="rounded-lg bg-zinc-800 px-4 py-2 text-sm font-medium hover:bg-zinc-700"
          >
            Join Session
          </button>
        </div>
        {pairStatus && <p className="text-sm text-zinc-400">{pairStatus}</p>}
      </section>
    </main>
  );
}