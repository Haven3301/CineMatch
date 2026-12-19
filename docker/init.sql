create extension if not exists "pgcrypto";

create table if not exists users (
  id uuid default gen_random_uuid() primary key,
  email text unique not null,
  password_hash text not null,
  created_at timestamptz default now()
);

create table if not exists profiles (
  id uuid references users(id) on delete cascade primary key,
  display_name text,
  country text default 'FR',
  services text[] default '{}',
  genres text[] default '{}',
  updated_at timestamptz default now()
);

create table if not exists films (
  id uuid default gen_random_uuid() primary key,
  title text not null,
  release_year int not null,
  genres text[] not null default '{}',
  language text default 'en',
  content_rating text default 'PG-13',
  poster_url text,
  overview text,
  availability jsonb not null default '{}'::jsonb
);

create table if not exists votes (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references users(id) on delete cascade not null,
  film_id uuid references films(id) on delete cascade not null,
  choice text check (choice in ('like', 'pass', 'save')) not null,
  created_at timestamptz default now(),
  unique(user_id, film_id)
);

create table if not exists sessions (
  id uuid default gen_random_uuid() primary key,
  invite_code text unique not null,
  created_by uuid references users(id) on delete cascade not null,
  status text default 'active',
  created_at timestamptz default now()
);

create table if not exists session_members (
  session_id uuid references sessions(id) on delete cascade not null,
  user_id uuid references users(id) on delete cascade not null,
  joined_at timestamptz default now(),
  primary key (session_id, user_id)
);

insert into films (title, release_year, genres, language, content_rating, overview, availability)
values
  ('Blade Runner 2049', 2017, '{"Sci-Fi","Thriller"}', 'en', 'R', 'A young blade runner discovers a long-buried secret that leads him to track down former blade runner Rick Deckard.', '{"FR": ["Netflix", "Prime Video"], "US": ["Netflix"]}'),
  ('Dune: Part Two', 2024, '{"Sci-Fi","Adventure"}', 'en', 'PG-13', 'Paul Atreides unites with Chani and the Fremen while seeking revenge against the conspirators who destroyed his family.', '{"FR": ["Canal+", "Max"], "US": ["Max"]}'),
  ('Parasite', 2019, '{"Thriller","Drama"}', 'ko', 'R', 'Greed and class discrimination threaten the newly formed symbiotic relationship between the wealthy Park family and the destitute Kim clan.', '{"FR": ["Prime Video", "Canal+"], "US": ["Max", "Hulu"]}'),
  ('Spider-Man: Across the Spider-Verse', 2023, '{"Animation","Action","Sci-Fi"}', 'en', 'PG', 'Miles Morales catapults across the Multiverse, where he encounters a team of Spider-People charged with protecting its very existence.', '{"FR": ["Canal+", "Netflix"], "US": ["Netflix"]}'),
  ('Anatomy of a Fall', 2023, '{"Drama","Crime"}', 'fr', 'R', 'A woman is suspected of her husband''s murder, and their blind son faces a moral dilemma as the sole witness.', '{"FR": ["Canal+"], "US": ["Hulu"]}'),
  ('Mad Max: Fury Road', 2015, '{"Action","Sci-Fi"}', 'en', 'R', 'In a post-apocalyptic wasteland, a woman rebels against a tyrannical ruler in search for her homeland with the aid of a group of female prisoners.', '{"FR": ["Netflix", "Max"], "US": ["Max"]}'),
  ('Arrival', 2016, '{"Sci-Fi","Drama"}', 'en', 'PG-13', 'A linguist works with the military to communicate with alien lifeforms after twelve mysterious spacecraft appear around the world.', '{"FR": ["Netflix", "Prime Video"], "US": ["Paramount+"]}'),
  ('Get Out', 2017, '{"Horror","Thriller"}', 'en', 'R', 'A young African-American visits his white girlfriend''s parents for the weekend, where his simmering uneasiness about their reception of him eventually reaches a boiling point.', '{"FR": ["Netflix", "Prime Video"], "US": ["Peacock"]}')
on conflict do nothing;