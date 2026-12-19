import { Suspense } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server"; // swap to @/utils/supabase/server if needed

async function AuthActions() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    return (
      <div className="space-y-4">
        <p className="text-sm opacity-75">Signed in as {user.email}</p>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/profile"
            className="px-4 py-2 rounded bg-foreground text-background font-medium"
          >
            1. Set Preferences
          </Link>
          <Link href="/discover" className="px-4 py-2 rounded border font-medium">
            2. Swipe Films
          </Link>
          <Link href="/matches" className="px-4 py-2 rounded border font-medium">
            3. View Matches
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex gap-3">
      <Link
        href="/auth/login"
        className="px-4 py-2 rounded bg-foreground text-background font-medium"
      >
        Sign In
      </Link>
      <Link href="/auth/sign-up" className="px-4 py-2 rounded border font-medium">
        Create Account
      </Link>
    </div>
  );
}

export default function HomePage() {
  return (
    <main className="p-6 max-w-xl mx-auto space-y-6">
      <h1 className="text-3xl font-bold">CinéMatch</h1>
      <p className="opacity-80">
        Pick your streaming services, swipe through films, and match on what to watch together.
      </p>

      <Suspense fallback={<p className="text-sm opacity-70">Checking session...</p>}>
        <AuthActions />
      </Suspense>
    </main>
  );
}