"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client"; // change to @/utils/supabase/client if needed

const COUNTRIES = [
  { code: "FR", label: "France" },
  { code: "US", label: "United States" },
  { code: "GB", label: "United Kingdom" },
  { code: "CA", label: "Canada" },
];

const STREAMING_SERVICES = [
  "Netflix",
  "Prime Video",
  "Canal+",
  "Disney+",
  "Max",
  "Paramount+",
  "Hulu",
  "Peacock",
];

const GENRES = [
  "Action",
  "Adventure",
  "Animation",
  "Comedy",
  "Crime",
  "Drama",
  "Horror",
  "Sci-Fi",
  "Thriller",
];

export default function ProfilePage() {
  const supabase = createClient();
  const [userId, setUserId] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [country, setCountry] = useState("FR");
  const [services, setServices] = useState<string[]>([]);
  const [genres, setGenres] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState("");

  useEffect(() => {
    async function loadProfile() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setLoading(false);
        return;
      }

      setUserId(user.id);

      const { data } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .maybeSingle();

      if (data) {
        setDisplayName(data.display_name ?? "");
        setCountry(data.country ?? "FR");
        setServices(data.services ?? []);
        setGenres(data.genres ?? []);
      }
      setLoading(false);
    }

    loadProfile();
  }, [supabase]);

  function toggleItem(list: string[], item: string, setter: (v: string[]) => void) {
    if (list.includes(item)) {
      setter(list.filter((i) => i !== item));
    } else {
      setter([...list, item]);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!userId) return;

    setStatus("Saving...");
    const { error } = await supabase.from("profiles").upsert({
      id: userId,
      display_name: displayName.trim() || null,
      country,
      services,
      genres,
      updated_at: new Date().toISOString(),
    });

    if (error) {
      setStatus(`Error: ${error.message}`);
    } else {
      setStatus("Saved!");
    }
  }

  if (loading) {
    return <main className="p-6 max-w-xl mx-auto">Loading profile...</main>;
  }

  if (!userId) {
    return (
      <main className="p-6 max-w-xl mx-auto space-y-4">
        <p>You need to sign in first.</p>
        <Link href="/" className="underline">
          Go to sign-in
        </Link>
      </main>
    );
  }

  return (
    <main className="p-6 max-w-xl mx-auto space-y-6">
      <nav className="flex gap-4 text-sm underline">
        <Link href="/">Home</Link>
        <Link href="/profile" className="font-bold">Profile</Link>
        <Link href="/discover">Discover</Link>
        <Link href="/matches">Matches</Link>
      </nav>

      <h1 className="text-2xl font-bold">Profile & Preferences</h1>

      <form onSubmit={handleSave} className="space-y-6">
        <div className="space-y-2">
          <label className="block text-sm font-medium">Display Name</label>
          <input
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Your name"
            className="w-full border rounded px-3 py-2 bg-transparent"
          />
        </div>

        <div className="space-y-2">
          <label className="block text-sm font-medium">Country</label>
          <select
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            className="w-full border rounded px-3 py-2 bg-background"
          >
            {COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2">
          <label className="block text-sm font-medium">Streaming Services</label>
          <div className="flex flex-wrap gap-2">
            {STREAMING_SERVICES.map((service) => {
              const active = services.includes(service);
              return (
                <button
                  type="button"
                  key={service}
                  onClick={() => toggleItem(services, service, setServices)}
                  className={`px-3 py-1.5 rounded border text-sm ${
                    active ? "bg-foreground text-background font-medium" : "opacity-75"
                  }`}
                >
                  {service}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <label className="block text-sm font-medium">Favorite Genres</label>
          <div className="flex flex-wrap gap-2">
            {GENRES.map((genre) => {
              const active = genres.includes(genre);
              return (
                <button
                  type="button"
                  key={genre}
                  onClick={() => toggleItem(genres, genre, setGenres)}
                  className={`px-3 py-1.5 rounded border text-sm ${
                    active ? "bg-foreground text-background font-medium" : "opacity-75"
                  }`}
                >
                  {genre}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-4">
          <button
            type="submit"
            className="px-4 py-2 rounded bg-foreground text-background font-medium"
          >
            Save Preferences
          </button>
          {status && <span className="text-sm">{status}</span>}
        </div>
      </form>
    </main>
  );
}