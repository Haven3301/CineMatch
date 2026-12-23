# CineMatch app

## Local development

Requirements: Node.js, npm, Docker, and credentials for TMDB and Supabase.

1. Copy `.env.example` to `.env.local` and fill in the required values.
2. From the repository root, start the local PostgreSQL database with
   `docker compose up -d`.
3. From this directory, install dependencies with `npm ci` and start Next.js
   with `npm run dev`.

Keep `.env.local` and production credentials out of Git. `NEXT_PUBLIC_*` values
are exposed to browsers; never put database passwords, TMDB credentials, or
other secrets in variables with that prefix.

## Security notes

- Mutating API requests require a same-origin `Origin` header, valid bounded
  JSON, and validated fields.
- Guest identity cookies are `HttpOnly`, `SameSite=Lax`, and `Secure` in
  production. Invite codes use cryptographically secure randomness.
- SQL values are passed as parameters. The PostgreSQL connection pool is
  bounded, and API responses containing profile or match data are not cached.
- The local database port binds to loopback only. The sample credentials are
  for local development only and must never be reused in production.

This app currently uses anonymous guest identities rather than requiring a
verified account for its database API. Before a public production launch, add
verified authentication and distributed rate limiting for guest creation,
invite-code attempts, and external API proxy routes. These protections depend
on deployment infrastructure and are not provided by the local development
setup.
