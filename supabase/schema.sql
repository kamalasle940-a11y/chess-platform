-- ChessSynth accounts + ratings schema.
-- Run this once in the Supabase SQL editor for the ChessSynth project.
-- Then set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY
-- (Project Settings -> API) in Vercel / .env.local.
-- For Google sign-in also enable Authentication -> Providers -> Google
-- and add <your-site>/auth/callback to Authentication -> URL Configuration
-- -> Redirect URLs.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (char_length(username) between 3 and 30),
  rating integer not null default 1200,
  puzzle_rating integer not null default 1200,
  wins integer not null default 0,
  losses integer not null default 0,
  draws integer not null default 0,
  puzzles_solved integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.games (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  opponent text not null,
  opponent_rating integer not null,
  result text not null check (result in ('win', 'loss', 'draw')),
  color text not null check (color in ('w', 'b')),
  time_control text not null default 'Unlimited',
  moves_pgn text not null default '',
  rating_change integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists profiles_rating_idx on public.profiles (rating desc);
create index if not exists profiles_puzzle_rating_idx on public.profiles (puzzle_rating desc);
create index if not exists games_user_created_idx on public.games (user_id, created_at desc);

alter table public.profiles enable row level security;
alter table public.games enable row level security;

-- Profiles are public to read (powers the leaderboard), but only the
-- owner can create or update their own row. Profile rows are created
-- client-side (upsert on first sign-in), so no auth trigger is needed.
drop policy if exists "profiles public read" on public.profiles;
create policy "profiles public read"
  on public.profiles for select
  using (true);

drop policy if exists "profiles own insert" on public.profiles;
create policy "profiles own insert"
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = id);

drop policy if exists "profiles own update" on public.profiles;
create policy "profiles own update"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Games are private: owners can read and insert only their own.
drop policy if exists "games own read" on public.games;
create policy "games own read"
  on public.games for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "games own insert" on public.games;
create policy "games own insert"
  on public.games for insert
  to authenticated
  with check (auth.uid() = user_id);
